import React, { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Loader2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { Modal } from '../../../components/ops/OpsUi';
import {
  updateEngineer,
  fetchDefaultRadius,
  sendEngineerPhoneOtp,
  verifyEngineerPhoneOtp,
  errorMessage
} from '../../../services/vendorJobsService';
import { TEAM_STATUS, PENDING_ON, AVAILABILITY, DAYS, to24h } from '../engineerMeta';

export const TeamStatusBadge = ({ row }) => {
  const meta = TEAM_STATUS[row.status] || TEAM_STATUS.INACTIVE;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${meta.cls}`}>
      {row.status === 'PENDING' && row.pendingOn ? PENDING_ON[row.pendingOn] : meta.label}
    </span>
  );
};

export const AvailabilityBadge = ({ availability }) => {
  const meta = AVAILABILITY[availability?.status] || AVAILABILITY.unavailable;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10px] font-bold whitespace-nowrap ${meta.cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
};

const input = 'w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none';
const Label = ({ children, hint }) => (
  <span className="block text-xs font-bold text-gray-700 mb-1">
    {children}{hint && <span className="font-normal text-gray-400"> — {hint}</span>}
  </span>
);

const ToggleSwitch = ({ checked, onChange, label, hint }) => (
  <div className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
    <div className="min-w-0">
      <p className="text-xs font-bold text-gray-800">{label}</p>
      {hint && <p className="text-[11px] text-gray-500 mt-0.5">{hint}</p>}
    </div>
    <button
      type="button"
      onClick={() => onChange(!checked)}
      aria-pressed={Boolean(checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? 'bg-blue-600' : 'bg-gray-300'}`}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

/**
 * Engineer profile form shared by Add Engineer and Edit. Services come from
 * the vendor's approved services so skills match routing's service names.
 */
export const EngineerForm = ({ id = 'engineer-form', initial = null, services = [], defaultRadiusKm = 10, onSubmit }) => {
  const editing = Boolean(initial);
  const serviceNames = services.map((s) => s.serviceName);
  const initialSkills = initial?.skills || [];
  const initialDays = initial?.schedule?.workingDays || [];
  const [f, setF] = useState(() => ({
    name: initial?.name || '',
    phone: initial?.phone || '',
    email: '',
    services: serviceNames.filter((n) => initialSkills.some((s) => s.toLowerCase() === n.toLowerCase())),
    extraSkills: initialSkills.filter((s) => !serviceNames.some((n) => n.toLowerCase() === s.toLowerCase())).join(', '),
    city: initial?.coverage?.city || '',
    cities: (initial?.coverage?.cities || []).join(', '),
    useDefaultRadius: initial?.coverage?.useDefaultRadius !== undefined ? Boolean(initial.coverage.useDefaultRadius) : true,
    serviceRadiusKm: initial?.coverage?.radiusKm ?? defaultRadiusKm,
    allDays: initialDays.length === 0,
    workingDays: initialDays,
    start: to24h(initial?.schedule?.workingHours?.start) || '09:00',
    end: to24h(initial?.schedule?.workingHours?.end) || '18:00',
    emergencyService: Boolean(initial?.schedule?.emergencyService),
    experienceYears: initial?.experienceYears ?? 0
  }));
  const [otpState, setOtpState] = useState({
    sent: false,
    otp: '',
    sending: false,
    verifying: false,
    verifiedPhone: '',
    proofToken: ''
  });
  const isPhoneVerified = Boolean(otpState.proofToken && otpState.verifiedPhone === f.phone);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const toggle = (k, v) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }));

  const handlePhoneChange = (e) => {
    const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
    setF((x) => ({ ...x, phone: cleaned }));
    if (otpState.verifiedPhone !== cleaned) {
      setOtpState({ sent: false, otp: '', sending: false, verifying: false, verifiedPhone: '', proofToken: '' });
    }
  };

  const handleSendOtp = async () => {
    if (!/^[6-9][0-9]{9}$/.test(f.phone)) {
      return toast.error('Enter a valid 10-digit mobile number first');
    }
    setOtpState((p) => ({ ...p, sending: true }));
    try {
      const res = await sendEngineerPhoneOtp(f.phone);
      setOtpState((p) => ({ ...p, sent: true, sending: false }));
      toast.success(res.devOtp ? `OTP sent (Dev OTP: ${res.devOtp})` : (res.message || 'OTP sent'));
    } catch (err) {
      setOtpState((p) => ({ ...p, sending: false }));
      toast.error(errorMessage(err, 'Failed to send OTP'));
    }
  };

  const handleVerifyOtp = async () => {
    if (!/^\d{6}$/.test(otpState.otp.trim())) {
      return toast.error('Enter the 6-digit OTP');
    }
    setOtpState((p) => ({ ...p, verifying: true }));
    try {
      const res = await verifyEngineerPhoneOtp(f.phone, otpState.otp.trim());
      setOtpState((p) => ({
        ...p,
        verifying: false,
        verifiedPhone: f.phone,
        proofToken: res.phoneVerificationToken || ''
      }));
      toast.success('Mobile number verified');
    } catch (err) {
      setOtpState((p) => ({ ...p, verifying: false }));
      toast.error(errorMessage(err, 'Invalid OTP'));
    }
  };

  const skills = useMemo(() => {
    const extra = f.extraSkills.split(',').map((s) => s.trim()).filter(Boolean);
    const seen = new Set();
    return [...f.services, ...extra].filter((s) => !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
  }, [f.services, f.extraSkills]);

  const submit = (e) => {
    e.preventDefault();
    if (!editing && f.name.trim().length < 2) return toast.error('Enter the engineer\'s full name');
    if (!editing && !/^[6-9][0-9]{9}$/.test(f.phone)) return toast.error('Enter a valid 10-digit mobile number');
    if (!skills.length) return toast.error('Pick at least one service or add a skill');
    if (!f.city.trim()) return toast.error('Enter the base city');
    if (!f.allDays && f.workingDays.length === 0) return toast.error('Pick at least one working day or enable All Days');
    if (f.start && f.end && f.end <= f.start) return toast.error('Working hours must end after they start');
    const body = {
      skills,
      city: f.city.trim(),
      cities: f.cities.split(',').map((s) => s.trim()).filter(Boolean),
      useDefaultRadius: f.useDefaultRadius,
      serviceRadiusKm: f.useDefaultRadius ? defaultRadiusKm : (Number(f.serviceRadiusKm) || defaultRadiusKm),
      workingDays: f.allDays ? [] : f.workingDays,
      workingHours: { start: f.start, end: f.end },
      emergencyService: f.emergencyService,
      experienceYears: Number(f.experienceYears) || 0
    };
    if (!editing) {
      Object.assign(body, {
        name: f.name.trim(),
        phone: f.phone,
        ...(f.email.trim() ? { email: f.email.trim() } : {}),
        ...(isPhoneVerified ? { phoneVerificationToken: otpState.proofToken } : {})
      });
    }
    return onSubmit(body);
  };

  return (
    <form id={id} onSubmit={submit} className="space-y-5">
      {!editing && (
        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block"><Label>Full name</Label><input required value={f.name} onChange={set('name')} className={input} autoComplete="name" /></label>
          <div>
            <Label hint={isPhoneVerified ? 'verified' : 'OTP verification'}>Mobile</Label>
            <div className="flex items-center gap-2">
              <input
                required
                inputMode="numeric"
                value={f.phone}
                onChange={handlePhoneChange}
                className={`${input} flex-1`}
                placeholder="10-digit mobile"
              />
              {isPhoneVerified ? (
                <span className="px-2.5 py-2 rounded-xl bg-green-50 border border-green-200 text-green-700 text-xs font-bold flex items-center gap-1 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  disabled={otpState.sending || !/^[6-9][0-9]{9}$/.test(f.phone)}
                  onClick={handleSendOtp}
                  className="px-3 py-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold hover:bg-blue-100 disabled:opacity-40 shrink-0"
                >
                  {otpState.sending ? 'Sending...' : otpState.sent ? 'Resend OTP' : 'Send OTP'}
                </button>
              )}
            </div>
            {otpState.sent && !isPhoneVerified && (
              <div className="flex items-center gap-2 mt-2">
                <input
                  inputMode="numeric"
                  maxLength={6}
                  value={otpState.otp}
                  onChange={(e) => setOtpState((p) => ({ ...p, otp: e.target.value.replace(/[^0-9]/g, '').slice(0, 6) }))}
                  placeholder="Enter 6-digit OTP"
                  className={`${input} flex-1`}
                />
                <button
                  type="button"
                  disabled={otpState.verifying || otpState.otp.length !== 6}
                  onClick={handleVerifyOtp}
                  className="px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-40 shrink-0"
                >
                  {otpState.verifying ? 'Verifying...' : 'Verify'}
                </button>
              </div>
            )}
          </div>
          <label className="block sm:col-span-2"><Label hint="optional">Email</Label><input type="email" value={f.email} onChange={set('email')} className={input} /></label>
        </fieldset>
      )}

      <fieldset>
        <Label hint="routing only offers jobs for services the engineer is skilled in">Services</Label>
        {services.length ? (
          <div className="flex flex-wrap gap-1.5">
            {services.map((s) => (
              <button type="button" key={s.serviceKey} onClick={() => toggle('services', s.serviceName)} aria-pressed={f.services.includes(s.serviceName)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${f.services.includes(s.serviceName) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-200'}`}>
                {s.serviceName}
              </button>
            ))}
          </div>
        ) : <p className="text-xs text-gray-500">No approved services on your account yet.</p>}
        <input value={f.extraSkills} onChange={set('extraSkills')} placeholder="Other skills, comma separated (e.g. Refrigeration, VRF)" aria-label="Other skills" className={`${input} mt-2`} />
      </fieldset>

      <fieldset className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block"><Label>Base city</Label><input value={f.city} onChange={set('city')} className={input} /></label>
          <label className="block"><Label hint="comma separated">Other cities</Label><input value={f.cities} onChange={set('cities')} placeholder="Dewas, Ujjain" className={input} /></label>
        </div>

        <ToggleSwitch
          checked={f.useDefaultRadius}
          onChange={(val) => setF((x) => ({ ...x, useDefaultRadius: val }))}
          label={`Use Platform Default Distance (${defaultRadiusKm} km)`}
          hint={f.useDefaultRadius ? 'Automatically follows Admin default distance' : 'Custom distance active — Admin default will not overwrite it'}
        />

        {!f.useDefaultRadius && (
          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label>Custom service radius (km)</Label>
              <span className="text-xs font-extrabold text-blue-700">{f.serviceRadiusKm} km</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min="1"
                max="200"
                value={f.serviceRadiusKm}
                onChange={set('serviceRadiusKm')}
                className={`${input} w-28 bg-white`}
              />
              {[5, 10, 25, 50].map((km) => (
                <button
                  type="button"
                  key={km}
                  onClick={() => setF((x) => ({ ...x, serviceRadiusKm: km }))}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border ${
                    Number(f.serviceRadiusKm) === km
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-200'
                  }`}
                >
                  {km} km
                </button>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2.5">
        <ToggleSwitch
          checked={f.allDays}
          onChange={(val) => setF((x) => ({ ...x, allDays: val }))}
          label="Available All Days (Mon – Sun)"
          hint={f.allDays ? 'Engineer is scheduled every day of the week' : 'Select specific working days below'}
        />
        {!f.allDays && (
          <div>
            <Label>Working days</Label>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d) => (
                <button type="button" key={d} onClick={() => toggle('workingDays', d)} aria-pressed={f.workingDays.includes(d)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${f.workingDays.includes(d) ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      <fieldset className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <label className="block"><Label>Starts</Label><input type="time" value={f.start} onChange={set('start')} className={input} /></label>
        <label className="block"><Label>Ends</Label><input type="time" value={f.end} onChange={set('end')} className={input} /></label>
        <label className="block"><Label>Experience (years)</Label><input type="number" min="0" max="60" value={f.experienceYears} onChange={set('experienceYears')} className={input} /></label>
      </fieldset>

      <ToggleSwitch
        checked={f.emergencyService}
        onChange={(val) => setF((x) => ({ ...x, emergencyService: val }))}
        label="Emergency Call-outs (Any Day)"
        hint="Allow urgent/emergency requests outside normal working days"
      />
      {!editing && !isPhoneVerified && (
        <p className="text-[11px] text-amber-700 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Unverified numbers will require OTP verification on the engineer&apos;s first app login.
        </p>
      )}
    </form>
  );
};

/** Edit skills, coverage and schedule of an engineer (identity is locked). */
export const EngineerEditModal = ({ engineer, services, onClose, onSaved }) => {
  const [busy, setBusy] = useState(false);
  const [defaultRadiusKm, setDefaultRadiusKm] = useState(10);

  useEffect(() => {
    let active = true;
    fetchDefaultRadius()
      .then((res) => {
        if (active && res?.data?.defaultRadiusKm) setDefaultRadiusKm(res.data.defaultRadiusKm);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const save = async (body) => {
    setBusy(true);
    try {
      await updateEngineer(engineer.id, body);
      toast.success(`${engineer.name} updated`);
      onSaved?.();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save engineer'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`Edit ${engineer.name}`}
      subtitle="Services, coverage and working schedule. Routing uses these immediately."
      onClose={onClose}
      wide
      footer={(
        <>
          <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-lg">Cancel</button>
          <button type="submit" form="engineer-edit-form" disabled={busy} className="px-5 py-2 bg-blue-600 text-white rounded-lg text-xs font-bold flex items-center gap-2 disabled:opacity-50">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Save changes
          </button>
        </>
      )}
    >
      <EngineerForm id="engineer-edit-form" initial={engineer} services={services} defaultRadiusKm={defaultRadiusKm} onSubmit={save} />
    </Modal>
  );
};
