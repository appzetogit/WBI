const Settings = require('../../models/Settings');
const Vendor = require('../../models/Vendor');

// Gateway/storage secrets never leave the server in full
const SECRET_FIELDS = ['razorpayKeySecret', 'razorpayWebhookSecret', 'cloudinaryApiSecret'];
const MASK = '••••••••';
const maskSecrets = (doc) => {
  const out = doc.toObject ? doc.toObject() : { ...doc };
  for (const f of SECRET_FIELDS) {
    if (out[f]) out[f] = `${MASK}${String(out[f]).slice(-4)}`;
  }
  return out;
};
// A masked value echoed back by the settings form means "unchanged"
const isMasked = (v) => typeof v === 'string' && v.startsWith(MASK);

// Get Global Settings
exports.getSettings = async (req, res, next) => {
  try {
    let settings = await Settings.findOne({ type: 'global' });

    // If no settings exist yet, create default
    if (!settings) {
      settings = await Settings.create({ type: 'global' });
    }

    res.status(200).json({
      success: true,
      settings: maskSecrets(settings)
    });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch settings'
    });
  }
};

// Update Global Settings
exports.updateSettings = async (req, res, next) => {
  try {
    const {
      visitedCharges,
      serviceGstPercentage,
      partsGstPercentage,
      servicePayoutPercentage,
      partsPayoutPercentage,
      tdsPercentage,
      platformFeePercentage,
      vendorCashLimit, // Add this
      cancellationPenalty,
      razorpayKeyId,
      razorpayKeySecret,
      razorpayWebhookSecret,
      cloudinaryCloudName,
      cloudinaryApiKey,
      cloudinaryApiSecret,
      // Billing Settings
      companyName, companyGSTIN, companyPAN, companyAddress, companyCity, companyState, companyPincode, companyPhone, companyEmail, invoicePrefix, sacCode,
      // Support Settings
      supportEmail, supportPhone, supportWhatsapp,
      // Booking Timing
      maxSearchTime, waveDuration, searchRadius,
      // Payment Control
      isOnlinePaymentEnabled,
      // Social Auth Control
      isAppleLoginEnabled,
      // Vendor payout policy
      payoutProvider,
      withdrawalEnabled,
      b2bFreelancerPayoutPercent,
      oneTimePlatformFee,
      minWithdrawalAmount,
      maxWithdrawalAmount,
      dailyWithdrawalLimit,
      autoApproveMaxAmount,
      requireWithdrawalOtp,
      requireVerifiedBank,
      allowUpiWithdrawal,
      allowBankWithdrawal,
      settlementSchedule,
      gstOnPlatformFee
    } = req.body;

    let settings = await Settings.findOne({ type: 'global' });

    if (!settings) {
      settings = await Settings.create({
        type: 'global',
        visitedCharges,
        serviceGstPercentage,
        partsGstPercentage,
        servicePayoutPercentage,
        partsPayoutPercentage,
        tdsPercentage,
        platformFeePercentage,
        vendorCashLimit, // Add this
        cancellationPenalty,
        razorpayKeyId,
        razorpayKeySecret,
        razorpayWebhookSecret,
        cloudinaryCloudName,
        cloudinaryApiKey,
        cloudinaryApiSecret
      });
    } else {
      // Update fields if provided
      if (visitedCharges !== undefined) settings.visitedCharges = visitedCharges;
      if (serviceGstPercentage !== undefined) settings.serviceGstPercentage = serviceGstPercentage;
      if (partsGstPercentage !== undefined) settings.partsGstPercentage = partsGstPercentage;
      if (servicePayoutPercentage !== undefined) settings.servicePayoutPercentage = servicePayoutPercentage;
      if (partsPayoutPercentage !== undefined) settings.partsPayoutPercentage = partsPayoutPercentage;
      if (tdsPercentage !== undefined) settings.tdsPercentage = tdsPercentage;
      if (platformFeePercentage !== undefined) settings.platformFeePercentage = platformFeePercentage;
      if (vendorCashLimit !== undefined) settings.vendorCashLimit = vendorCashLimit; // Add this
      if (cancellationPenalty !== undefined) settings.cancellationPenalty = cancellationPenalty;
      if (razorpayKeyId !== undefined) settings.razorpayKeyId = razorpayKeyId;
      if (razorpayKeySecret !== undefined && !isMasked(razorpayKeySecret)) settings.razorpayKeySecret = razorpayKeySecret;
      if (razorpayWebhookSecret !== undefined && !isMasked(razorpayWebhookSecret)) settings.razorpayWebhookSecret = razorpayWebhookSecret;
      if (cloudinaryCloudName !== undefined) settings.cloudinaryCloudName = cloudinaryCloudName;
      if (cloudinaryApiKey !== undefined) settings.cloudinaryApiKey = cloudinaryApiKey;
      if (cloudinaryApiSecret !== undefined && !isMasked(cloudinaryApiSecret)) settings.cloudinaryApiSecret = cloudinaryApiSecret;

      if (cloudinaryApiSecret !== undefined && !isMasked(cloudinaryApiSecret)) settings.cloudinaryApiSecret = cloudinaryApiSecret;

      // Billing update
      if (companyName !== undefined) settings.companyName = companyName;
      if (companyGSTIN !== undefined) settings.companyGSTIN = companyGSTIN;
      if (companyPAN !== undefined) settings.companyPAN = companyPAN;
      if (companyAddress !== undefined) settings.companyAddress = companyAddress;
      if (companyCity !== undefined) settings.companyCity = companyCity;
      if (companyState !== undefined) settings.companyState = companyState;
      if (companyPincode !== undefined) settings.companyPincode = companyPincode;
      if (companyPhone !== undefined) settings.companyPhone = companyPhone;
      if (companyEmail !== undefined) settings.companyEmail = companyEmail;
      if (invoicePrefix !== undefined) settings.invoicePrefix = invoicePrefix;
      if (sacCode !== undefined) settings.sacCode = sacCode;

      // Support update
      if (supportEmail !== undefined) settings.supportEmail = supportEmail;
      if (supportPhone !== undefined) settings.supportPhone = supportPhone;
      if (supportWhatsapp !== undefined) settings.supportWhatsapp = supportWhatsapp;

      // Booking Timing update
      if (maxSearchTime !== undefined) settings.maxSearchTime = maxSearchTime;
      if (waveDuration !== undefined) settings.waveDuration = waveDuration;
      if (searchRadius !== undefined) settings.searchRadius = searchRadius;
      if (isOnlinePaymentEnabled !== undefined) settings.isOnlinePaymentEnabled = isOnlinePaymentEnabled;
      if (isAppleLoginEnabled !== undefined) settings.isAppleLoginEnabled = Boolean(isAppleLoginEnabled);

      if (payoutProvider !== undefined) settings.payoutProvider = payoutProvider;
      if (withdrawalEnabled !== undefined) settings.withdrawalEnabled = withdrawalEnabled;
      if (oneTimePlatformFee !== undefined) settings.oneTimePlatformFee = Number(oneTimePlatformFee);
      if (b2bFreelancerPayoutPercent !== undefined) {
        settings.b2bFreelancerPayoutPercent = b2bFreelancerPayoutPercent === '' || b2bFreelancerPayoutPercent === null
          ? null : Number(b2bFreelancerPayoutPercent);
      }
      if (minWithdrawalAmount !== undefined) settings.minWithdrawalAmount = minWithdrawalAmount;
      if (maxWithdrawalAmount !== undefined) settings.maxWithdrawalAmount = maxWithdrawalAmount;
      if (dailyWithdrawalLimit !== undefined) settings.dailyWithdrawalLimit = dailyWithdrawalLimit;
      if (autoApproveMaxAmount !== undefined) settings.autoApproveMaxAmount = autoApproveMaxAmount;
      if (requireWithdrawalOtp !== undefined) settings.requireWithdrawalOtp = requireWithdrawalOtp;
      if (requireVerifiedBank !== undefined) settings.requireVerifiedBank = requireVerifiedBank;
      if (allowUpiWithdrawal !== undefined) settings.allowUpiWithdrawal = allowUpiWithdrawal;
      if (allowBankWithdrawal !== undefined) settings.allowBankWithdrawal = allowBankWithdrawal;
      if (settlementSchedule !== undefined) settings.settlementSchedule = settlementSchedule;
      if (gstOnPlatformFee !== undefined) settings.gstOnPlatformFee = gstOnPlatformFee;

      await settings.save();
    }

    // Propagate vendorCashLimit to all existing vendors if it was changed
    if (vendorCashLimit !== undefined) {
      console.log(`Updating all vendors with new cash limit: ${vendorCashLimit}`);
      await Vendor.updateMany(
        {}, // Filter: all vendors
        { $set: { 'wallet.cashLimit': vendorCashLimit } }
      );
    }

    // Only propagate searchRadius to vendors following the platform default (never overwrite custom overrides)
    if (searchRadius !== undefined) {
      await Vendor.updateMany(
        { 'settings.useDefaultRadius': { $ne: false } },
        { $set: { 'settings.serviceRange': searchRadius, serviceRadiusKm: searchRadius } }
      );
    }

    res.status(200).json({
      success: true,
      message: 'System settings updated successfully',
      settings: maskSecrets(settings)
    });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update settings'
    });
  }
};
// Get Public Settings (Visited Charges, GST)
exports.getPublicSettings = async (req, res, next) => {
  try {
    let settings = await Settings.findOne({ type: 'global' }).select('visitedCharges serviceGstPercentage partsGstPercentage supportEmail supportPhone supportWhatsapp cancellationPenalty companyName companyAddress companyCity companyState companyPincode companyPhone companyEmail isOnlinePaymentEnabled isAppleLoginEnabled');

    // Default if not found (fallback values)
    if (!settings) {
      settings = { visitedCharges: 29, serviceGstPercentage: 18, partsGstPercentage: 18, isAppleLoginEnabled: false };
    }

    res.status(200).json({
      success: true,
      settings
    });
  } catch (error) {
    console.error('Error fetching public settings:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch settings'
    });
  }
};
