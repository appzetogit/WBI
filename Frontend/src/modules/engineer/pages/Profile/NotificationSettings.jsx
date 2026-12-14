import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiVolume2, FiSmartphone, FiBriefcase, FiTool, FiCreditCard, FiUser } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import PageHeader from '../../components/common/PageHeader';
import engineerService from '../../../../services/engineerService';

const getPushService = () => import('../../../../services/pushNotificationService');

const NotificationSettings = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const defaultPrefs = {
    jobs: true,
    workUpdates: true,
    payments: true,
    account: true
  };

  const [formData, setFormData] = useState({
    notifications: true,
    soundAlerts: true,
    notificationPreferences: { ...defaultPrefs }
  });

  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const res = await engineerService.getProfile();
        if (res.success && (res.engineer || res.worker)) {
          const w = res.engineer || res.worker;
          const prefs = w.settings?.notificationPreferences || {};
          setFormData({
            notifications: w.settings?.notifications ?? true,
            soundAlerts: w.settings?.soundAlerts ?? true,
            notificationPreferences: {
              jobs: prefs.jobs ?? true,
              workUpdates: prefs.workUpdates ?? true,
              payments: prefs.payments ?? true,
              account: prefs.account ?? true
            }
          });
        }
      } catch (err) {
        toast.error('Failed to load settings');
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  const masterOn = formData.notifications;

  const setPref = (key, value) => {
    setFormData((prev) => ({
      ...prev,
      notificationPreferences: { ...prev.notificationPreferences, [key]: value }
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await engineerService.updateProfile({
        settings: {
          notifications: formData.notifications,
          soundAlerts: formData.soundAlerts,
          notificationPreferences: formData.notificationPreferences,
          language: 'en'
        }
      });

      const engineerData = JSON.parse(localStorage.getItem('engineerData') || '{}');
      engineerData.settings = {
        ...(engineerData.settings || {}),
        notifications: formData.notifications,
        soundAlerts: formData.soundAlerts,
        notificationPreferences: formData.notificationPreferences
      };
      localStorage.setItem('engineerData', JSON.stringify(engineerData));

      if (formData.notifications) {
        try {
          const push = await getPushService();
          await push.registerFCMToken('engineer', true);
        } catch (_) {
          /* permission denied */
        }
      }

      toast.success('Settings updated successfully');
      navigate(-1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  const Toggle = ({ label, icon, value, onChange, description, disabled }) => (
    <div className={`flex items-center gap-3 px-3 py-2.5 ${disabled ? 'opacity-50' : ''}`}>
      <span className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">{icon}</span>
      <div className="flex-1 min-w-0">
        <h4 className="text-body font-bold text-gray-900">{label}</h4>
        <p className="text-caption text-gray-500 leading-snug">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        disabled={disabled}
        onClick={onChange}
        className={`w-10 h-6 rounded-full p-0.5 flex shrink-0 transition-colors ${value ? 'bg-teal-600 justify-end' : 'bg-gray-300 justify-start'} disabled:cursor-not-allowed`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow" />
      </button>
    </div>
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FCFC] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-teal-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FCFC] font-sans text-[#0F172A] ">
      <div className="sticky top-0 z-30">
        <PageHeader title="Notification Settings" onBack={() => navigate(-1)} />
      </div>

      <main className="px-4 py-3 space-y-3">
        <section>
          <p className="text-caption font-bold uppercase tracking-wider text-gray-400 px-1 mb-1.5">General</p>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
          <Toggle
            label="Push notifications"
            description="Master switch for alerts on this device (jobs, work, payments)."
            icon={<FiSmartphone />}
            value={formData.notifications}
            onChange={() => setFormData({ ...formData, notifications: !formData.notifications })}
          />

          <Toggle
            label="Sound alerts"
            description="Ring or chime for urgent new job requests."
            icon={<FiVolume2 />}
            value={formData.soundAlerts}
            onChange={() => setFormData({ ...formData, soundAlerts: !formData.soundAlerts })}
          />
          </div>
        </section>

        <section>
          <p className="text-caption font-bold uppercase tracking-wider text-gray-400 px-1 mb-1.5">Categories</p>
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm divide-y divide-gray-100">
          <Toggle
            label="Jobs & assignments"
            description="Vendor ops jobs, freelancer pool projects, and B2B offers."
            icon={<FiBriefcase />}
            value={formData.notificationPreferences.jobs}
            disabled={!masterOn}
            onChange={() => setPref('jobs', !formData.notificationPreferences.jobs)}
          />

          <Toggle
            label="Work updates"
            description="Status changes, reminders, and project milestones."
            icon={<FiTool />}
            value={formData.notificationPreferences.workUpdates}
            disabled={!masterOn}
            onChange={() => setPref('workUpdates', !formData.notificationPreferences.workUpdates)}
          />

          <Toggle
            label="Payments & wallet"
            description="Earnings credited, withdrawal submitted, and payout processed."
            icon={<FiCreditCard />}
            value={formData.notificationPreferences.payments}
            disabled={!masterOn}
            onChange={() => setPref('payments', !formData.notificationPreferences.payments)}
          />

          <Toggle
            label="Account"
            description="Profile, verification, and important platform messages."
            icon={<FiUser />}
            value={formData.notificationPreferences.account}
            disabled={!masterOn}
            onChange={() => setPref('account', !formData.notificationPreferences.account)}
          />
          </div>
        </section>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-full bg-teal-600 text-white text-card font-bold py-3 rounded-xl flex items-center justify-center disabled:opacity-70"
        >
          {saving ? (
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : (
            'Save preferences'
          )}
        </button>
      </main>
    </div>
  );
};

export default NotificationSettings;
