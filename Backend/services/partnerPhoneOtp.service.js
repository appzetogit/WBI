const jwt = require('jsonwebtoken');
const Engineer = require('../models/Engineer');
const Worker = require('../models/Worker');
const Settings = require('../models/Settings');
const BookingAssignmentConfig = require('../models/BookingAssignmentConfig');
const { TOKEN_TYPES } = require('../utils/constants');
const { createOTPToken, verifyOTPToken, markTokenAsUsed } = require('./otpService');
const { sendOTP } = require('./smsService');

const PHONE_RX = /^[6-9][0-9]{9}$/;
const normalizePhone = (raw = '') => String(raw).replace(/[^0-9]/g, '').slice(-10);

const getOtpSigningSecret = () =>
  process.env.JWT_SECRET || process.env.ADMIN_JWT_SECRET || 'wbi_partner_otp_dev_secret';

/**
 * Resolve the current platform default search radius (km).
 * Uses Settings.searchRadius or global BookingAssignmentConfig.maxRadiusKm (fallback 10).
 */
const getPlatformDefaultRadiusKm = async () => {
  const [globalSettings, dispatchCfg] = await Promise.all([
    Settings.findOne({ type: 'global' }).select('searchRadius').lean().catch(() => null),
    BookingAssignmentConfig.findOne({ serviceId: null }).select('maxRadiusKm initialRadiusKm').lean().catch(() => null)
  ]);
  const fromSettings = Number(globalSettings?.searchRadius);
  if (Number.isFinite(fromSettings) && fromSettings > 0) return fromSettings;
  const fromCfg = Number(dispatchCfg?.maxRadiusKm || dispatchCfg?.initialRadiusKm);
  if (Number.isFinite(fromCfg) && fromCfg > 0) return fromCfg;
  return 10;
};

/**
 * Send a 6-digit phone verification OTP before creating an Engineer or Worker.
 */
const sendPartnerPhoneOtp = async ({ phone, roleType = 'engineer', checkDuplicate = true }) => {
  const normalized = normalizePhone(phone);
  if (!PHONE_RX.test(normalized)) {
    return { ok: false, statusCode: 400, message: 'Enter a valid 10-digit mobile number' };
  }

  if (checkDuplicate) {
    if (roleType === 'engineer') {
      const existing = await Engineer.findOne({ phone: normalized }).select('_id').lean();
      if (existing) {
        return { ok: false, statusCode: 409, message: 'An engineer account already exists for this phone number' };
      }
    } else if (roleType === 'worker') {
      const existing = await Worker.findOne({ phone: normalized, vendorId: { $ne: null } }).select('_id').lean();
      if (existing) {
        return { ok: false, statusCode: 409, message: 'A worker with this phone number is already registered with a vendor' };
      }
    }
  }

  const { otp } = await createOTPToken({
    phone: normalized,
    type: TOKEN_TYPES.PHONE_VERIFICATION,
    expiryMinutes: 10
  });

  const smsRes = await sendOTP(normalized, otp);
  const isProd = process.env.NODE_ENV === 'production';

  return {
    ok: true,
    statusCode: 200,
    message: smsRes.success ? 'OTP sent to mobile number' : 'OTP generated (SMS gateway not configured in dev)',
    ...(isProd ? {} : (!smsRes.success || smsRes.bypassed ? { devOtp: otp } : {}))
  };
};

/**
 * Verify a 6-digit OTP and issue a short-lived signed proof token for that phone number.
 */
const verifyPartnerPhoneOtp = async ({ phone, otp }) => {
  const normalized = normalizePhone(phone);
  if (!PHONE_RX.test(normalized)) {
    return { ok: false, statusCode: 400, message: 'Enter a valid 10-digit mobile number' };
  }
  const cleanOtp = String(otp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, statusCode: 400, message: 'Enter a valid 6-digit OTP' };
  }

  const result = await verifyOTPToken({
    phone: normalized,
    otp: cleanOtp,
    type: TOKEN_TYPES.PHONE_VERIFICATION
  });

  if (!result.success) {
    return { ok: false, statusCode: 400, message: result.message || 'Invalid or expired OTP' };
  }

  await markTokenAsUsed(result.tokenDoc._id);

  const phoneVerificationToken = jwt.sign(
    { phone: normalized, purpose: 'partner_phone_verified' },
    getOtpSigningSecret(),
    { expiresIn: '30m' }
  );

  return {
    ok: true,
    statusCode: 200,
    message: 'Mobile number verified',
    phoneVerificationToken
  };
};

/**
 * Validate a server-issued verification proof token against the submitted phone number.
 */
const verifyPhoneProofToken = (phone, token) => {
  if (!token || typeof token !== 'string') return false;
  try {
    const normalized = normalizePhone(phone);
    const decoded = jwt.verify(token, getOtpSigningSecret());
    return decoded?.purpose === 'partner_phone_verified' && decoded?.phone === normalized;
  } catch (_) {
    return false;
  }
};

module.exports = {
  normalizePhone,
  getPlatformDefaultRadiusKm,
  sendPartnerPhoneOtp,
  verifyPartnerPhoneOtp,
  verifyPhoneProofToken
};
