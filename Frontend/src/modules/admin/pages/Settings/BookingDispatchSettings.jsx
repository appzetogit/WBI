import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  FiArrowDown,
  FiArrowUp,
  FiCheckCircle,
  FiPlus,
  FiRefreshCw,
  FiSave,
  FiSliders,
  FiUserCheck,
  FiUsers,
  FiBriefcase,
  FiX
} from 'react-icons/fi';
import {
  deleteServiceDispatchConfig,
  getBookingDispatchConfigs,
  updateGlobalDispatchConfig,
  updateServiceDispatchConfig
} from '../../services/bookingDispatchConfigService';
import Select from '../../components/common/Select';

const POOL_META = {
  independentEngineer: {
    label: 'Independent Engineers',
    subtitle: 'Freelance engineers not under any vendor. Matched strictly to services they selected.',
    icon: FiUserCheck,
    accent: 'blue'
  },
  vendor: {
    label: 'Vendors & Vendor Engineers',
    subtitle: 'Verified vendors who have engineers under them (or direct dispatch to vendor engineers).',
    icon: FiBriefcase,
    accent: 'purple'
  },
  worker: {
    label: 'Field Workers',
    subtitle: 'On-ground field technicians (independent or vendor-linked).',
    icon: FiUsers,
    accent: 'emerald'
  }
};

const defaultForm = () => ({
  serviceId: null,
  label: 'Global Booking Dispatch Policy',
  isActive: true,
  autoAssignEnabled: true,
  adminApprovalRequired: false,
  allowPerBookingOverride: true,
  initialRadiusKm: 10,
  radiusStepKm: 15,
  maxRadiusKm: 50,
  priorityOrder: ['independentEngineer', 'vendor', 'worker'],
  pools: {
    independentEngineer: {
      enabled: false,
      deliveryMode: 'one_at_a_time',
      responseTimeoutSec: 30,
      maxCandidates: 5,
      strictServiceMatch: true,
      matchLevel: 'sub_service',
      requireOnline: true,
      excludeBusy: true,
      maxActiveJobs: 3
    },
    vendor: {
      enabled: false,
      deliveryMode: 'one_at_a_time',
      responseTimeoutSec: 45,
      maxCandidates: 5,
      strictServiceMatch: true,
      matchLevel: 'category',
      requireAvailableVendorEngineer: true,
      vendorAssignmentFlow: 'vendor_assigns_engineer',
      requireOnline: false,
      excludeBusy: false,
      maxActiveJobs: 10
    },
    worker: {
      enabled: true,
      deliveryMode: 'broadcast',
      responseTimeoutSec: 30,
      maxCandidates: 10,
      strictServiceMatch: true,
      matchLevel: 'sub_service',
      workerScope: 'all',
      requireOnline: true,
      excludeBusy: true,
      maxActiveJobs: 3
    }
  },
  fallbackOnNoMatch: 'admin_queue',
  fallbackOnAllRejected: 'admin_queue',
  allowAutoCancelOnAdminTimeout: false
});

const Toggle = ({ checked, onChange, label, description, color = 'blue' }) => {
  const activeBg = color === 'purple' ? 'bg-purple-600' : color === 'emerald' ? 'bg-emerald-600' : 'bg-blue-600';
  return (
    <div className="flex items-center justify-between gap-4 p-3.5 bg-gray-50 rounded-xl border border-gray-100">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-gray-800">{label}</p>
        {description && <p className="text-xs text-gray-500 mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        aria-pressed={Boolean(checked)}
        className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 ${checked ? activeBg : 'bg-gray-300'}`}
      >
        <span
          className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
};

const BookingDispatchSettings = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [globalConfig, setGlobalConfig] = useState(defaultForm());
  const [serviceConfigs, setServiceConfigs] = useState([]);
  const [services, setServices] = useState([]);
  const [selectedScope, setSelectedScope] = useState('DEFAULT'); // 'DEFAULT' or serviceId
  const [newServiceId, setNewServiceId] = useState('');
  const [showServicePicker, setShowServicePicker] = useState(false);
  const [form, setForm] = useState(defaultForm());

  const loadConfigs = async (keepScope = null) => {
    setLoading(true);
    try {
      const res = await getBookingDispatchConfigs();
      const data = res?.data || {};
      const gCfg = { ...defaultForm(), ...(data.globalConfig || {}), serviceId: null };
      const sCfgs = data.serviceConfigs || [];
      setGlobalConfig(gCfg);
      setServiceConfigs(sCfgs);
      setServices(data.services || []);

      const targetScope = keepScope || selectedScope;
      if (targetScope === 'DEFAULT') {
        setForm(gCfg);
      } else {
        const found = sCfgs.find((c) => String(c.serviceId) === String(targetScope));
        if (found) {
          setForm({ ...defaultForm(), ...found });
        } else {
          setSelectedScope('DEFAULT');
          setForm(gCfg);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load booking dispatch settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfigs('DEFAULT');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleScopeChange = (scope) => {
    setSelectedScope(scope);
    if (scope === 'DEFAULT') {
      setForm({ ...defaultForm(), ...globalConfig, serviceId: null });
      return;
    }
    const existing = serviceConfigs.find((c) => String(c.serviceId) === String(scope));
    if (existing) {
      setForm({ ...defaultForm(), ...existing });
    } else {
      const svc = services.find((s) => String(s._id) === String(scope));
      setForm({
        ...defaultForm(),
        ...globalConfig,
        serviceId: scope,
        label: svc ? `${svc.name} Dispatch Policy` : 'Service Dispatch Policy'
      });
    }
  };

  const handleAddServiceOverride = () => {
    if (!newServiceId) return;
    handleScopeChange(newServiceId);
    setNewServiceId('');
    setShowServicePicker(false);
  };

  const updatePool = (poolKey, field, value) => {
    setForm((prev) => ({
      ...prev,
      pools: {
        ...prev.pools,
        [poolKey]: {
          ...prev.pools[poolKey],
          [field]: value
        }
      }
    }));
  };

  const movePoolPriority = (index, direction) => {
    setForm((prev) => {
      const next = [...prev.priorityOrder];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, priorityOrder: next };
    });
  };

  const handleSave = async () => {
    const enabledPools = form.priorityOrder.filter((k) => form.pools[k]?.enabled);
    if (form.autoAssignEnabled && enabledPools.length === 0) {
      toast.error('Enable at least one target pool (Engineer, Vendor, or Worker), or turn Auto-Dispatch OFF.');
      return;
    }

    setSaving(true);
    try {
      if (selectedScope === 'DEFAULT') {
        await updateGlobalDispatchConfig(form);
        toast.success('Global booking dispatch settings saved');
      } else {
        await updateServiceDispatchConfig(selectedScope, form);
        toast.success('Service dispatch override saved');
      }
      await loadConfigs(selectedScope);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOverride = async (targetServiceId = selectedScope) => {
    if (!targetServiceId || targetServiceId === 'DEFAULT') return;
    const isSavedOverride = serviceConfigs.some((c) => String(c.serviceId) === String(targetServiceId));
    if (!isSavedOverride) {
      handleScopeChange('DEFAULT');
      return;
    }

    setSaving(true);
    try {
      await deleteServiceDispatchConfig(targetServiceId);
      toast.success('Service rule removed; using All Services default');
      if (String(selectedScope) === String(targetServiceId)) {
        setSelectedScope('DEFAULT');
        await loadConfigs('DEFAULT');
      } else {
        await loadConfigs(selectedScope);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove service rule');
    } finally {
      setSaving(false);
    }
  };

  const summaryText = useMemo(() => {
    if (!form.autoAssignEnabled) {
      return 'Auto-Dispatch is OFF. All incoming booking requests go straight to the Admin Queue for manual assignment.';
    }
    const prefix = form.adminApprovalRequired
      ? 'Bookings pause in Admin Queue for approval first, then dispatch to '
      : 'Bookings auto-dispatch immediately to ';
    const activeSteps = form.priorityOrder
      .filter((k) => form.pools[k]?.enabled)
      .map((k, idx) => {
        const p = form.pools[k];
        const modeLabel = p.deliveryMode === 'one_at_a_time' ? 'One-at-a-Time' : 'Broadcast';
        return `${idx + 1}. ${POOL_META[k].label} (${modeLabel}, ${p.responseTimeoutSec}s timeout, max ${p.maxCandidates})`;
      });
    const route = activeSteps.length ? activeSteps.join(' -> ') : 'no enabled pools';
    const fallback = form.fallbackOnNoMatch === 'admin_queue' ? 'Admin Queue' : 'Auto-Cancel & Restore Cart';
    return `${prefix}${route}. If nobody matches or accepts, route to ${fallback}.`;
  }, [form]);

  const unconfiguredServices = useMemo(() => {
    const existingIds = new Set(serviceConfigs.map((c) => String(c.serviceId)));
    return services.filter((s) => !existingIds.has(String(s._id)));
  }, [services, serviceConfigs]);

  const activeServiceName = useMemo(() => {
    if (selectedScope === 'DEFAULT') return null;
    const saved = serviceConfigs.find((c) => String(c.serviceId) === String(selectedScope));
    if (saved?.serviceName) return saved.serviceName;
    const svc = services.find((s) => String(s._id) === String(selectedScope));
    return svc?.name || 'Selected Service';
  }, [selectedScope, serviceConfigs, services]);

  const isEditingUnsavedDraft = useMemo(() => {
    if (selectedScope === 'DEFAULT') return false;
    return !serviceConfigs.some((c) => String(c.serviceId) === String(selectedScope));
  }, [selectedScope, serviceConfigs]);

  if (loading) {
    return (
      <div className="bg-white rounded-xl p-8 border border-gray-100 text-center text-gray-500">
        Loading booking dispatch settings...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Scope Bar */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-blue-50 rounded-xl text-blue-600">
              <FiSliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Booking Dispatch Settings</h2>
              <p className="text-sm text-gray-500">
                Control whether booking requests go to Independent Engineers, Vendors, Field Workers, or Admin—and whether they go one-at-a-time or broadcast.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadConfigs(selectedScope)}
              className="px-3 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg flex items-center gap-1.5"
            >
              <FiRefreshCw className="w-4 h-4" /> Refresh
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg flex items-center gap-1.5 shadow-sm"
            >
              <FiSave className="w-4 h-4" />{' '}
              {saving ? 'Saving...' : activeServiceName ? `Save Rule (${activeServiceName})` : 'Save Settings'}
            </button>
          </div>
        </div>

        {/* Clean Rule Selector: All Services Default + Optional Per-Service Pills */}
        <div className="pt-3 border-t border-gray-100 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-gray-500 mr-1">Rules apply to:</span>

            <button
              type="button"
              onClick={() => handleScopeChange('DEFAULT')}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors border ${
                selectedScope === 'DEFAULT'
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              All Services (Default)
            </button>

            {serviceConfigs.map((sc) => {
              const isActive = String(selectedScope) === String(sc.serviceId);
              return (
                <div
                  key={sc.serviceId}
                  className={`inline-flex items-center rounded-full text-xs font-semibold border transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                      : 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleScopeChange(String(sc.serviceId))}
                    className="pl-3 pr-1.5 py-1.5"
                  >
                    {sc.serviceName}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleDeleteOverride(String(sc.serviceId))}
                    title="Remove custom rule and revert to All Services default"
                    className={`pr-2 pl-1 py-1.5 rounded-r-full transition-colors ${
                      isActive ? 'hover:text-red-200' : 'text-blue-600 hover:text-red-600'
                    }`}
                  >
                    <FiX className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            {isEditingUnsavedDraft && activeServiceName && (
              <div className="inline-flex items-center rounded-full text-xs font-semibold border bg-amber-50 text-amber-800 border-amber-300">
                <span className="pl-3 pr-1.5 py-1.5">{activeServiceName} (Unsaved)</span>
                <button
                  type="button"
                  onClick={() => handleScopeChange('DEFAULT')}
                  title="Discard unsaved rule"
                  className="pr-2 pl-1 py-1.5 text-amber-700 hover:text-red-600"
                >
                  <FiX className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {unconfiguredServices.length > 0 && !showServicePicker && (
              <button
                type="button"
                onClick={() => setShowServicePicker(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-gray-600 bg-white border border-dashed border-gray-300 hover:border-blue-400 hover:text-blue-600 transition-colors"
              >
                <FiPlus className="w-3.5 h-3.5" /> Add service exception
              </button>
            )}
          </div>

          {showServicePicker && (
            <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200">
              <span className="text-xs font-medium text-gray-600">Create custom rule for:</span>
              <Select
                value={newServiceId}
                onChange={(e) => setNewServiceId(e.target.value)}
                className="min-w-[220px] flex-1 max-w-xs px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
              >
                <option value="">Choose a service...</option>
                {unconfiguredServices.map((s) => (
                  <option key={s._id} value={String(s._id)}>
                    {s.name}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                disabled={!newServiceId}
                onClick={handleAddServiceOverride}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg"
              >
                Configure
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowServicePicker(false);
                  setNewServiceId('');
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 rounded-lg"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        {/* Live Plain-English Summary */}
        <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-100 flex items-start gap-2.5 text-sm text-blue-900">
          <FiCheckCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Active Routing Behavior: </span>
            <span>{summaryText}</span>
          </div>
        </div>
      </div>

      {/* Master Control Toggles */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 space-y-4">
        <h3 className="text-base font-bold text-gray-900">1. Master Dispatch Controls</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Toggle
            checked={form.autoAssignEnabled}
            onChange={(val) => setForm((p) => ({ ...p, autoAssignEnabled: val }))}
            label="Auto-Dispatch Enabled"
            description="Turn OFF to send every booking straight to Admin for manual assignment."
          />
          <Toggle
            checked={form.adminApprovalRequired}
            onChange={(val) => setForm((p) => ({ ...p, adminApprovalRequired: val }))}
            label="Admin Approval Before Dispatch"
            description="Pause bookings in Admin Queue until Admin clicks Dispatch."
          />
          <Toggle
            checked={form.allowPerBookingOverride}
            onChange={(val) => setForm((p) => ({ ...p, allowPerBookingOverride: val }))}
            label="Allow Per-Booking Override"
            description="Let Admin change target pool or mode directly from Booking Detail."
          />
        </div>
      </div>

      {/* Target Pools & Priority Order */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 space-y-4">
        <div>
          <h3 className="text-base font-bold text-gray-900">2. Who Receives Requests & Priority Order</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Toggle pools ON/OFF and use the arrows to choose who gets the request first. Disabled pools are skipped.
          </p>
        </div>

        <div className="space-y-4">
          {form.priorityOrder.map((poolKey, index) => {
            const meta = POOL_META[poolKey];
            const pool = form.pools[poolKey] || {};
            const Icon = meta.icon;

            return (
              <div
                key={poolKey}
                className={`rounded-xl border transition-all ${
                  pool.enabled ? 'border-gray-200 bg-white shadow-sm' : 'border-gray-100 bg-gray-50/60 opacity-80'
                }`}
              >
                {/* Pool Header */}
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100">
                  <div className="flex items-start gap-3">
                    <span className="w-7 h-7 rounded-lg bg-gray-100 text-gray-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      #{index + 1}
                    </span>
                    <div className="p-2 rounded-lg bg-blue-50 text-blue-600 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-gray-900">{meta.label}</h4>
                      <p className="text-xs text-gray-500">{meta.subtitle}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => movePoolPriority(index, -1)}
                      className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                      title="Move priority higher"
                    >
                      <FiArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={index === form.priorityOrder.length - 1}
                      onClick={() => movePoolPriority(index, 1)}
                      className="p-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                      title="Move priority lower"
                    >
                      <FiArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updatePool(poolKey, 'enabled', !pool.enabled)}
                      aria-pressed={Boolean(pool.enabled)}
                      className={`relative w-12 h-7 rounded-full transition-colors duration-200 ml-2 ${
                        pool.enabled ? 'bg-blue-600' : 'bg-gray-300'
                      }`}
                    >
                      <span
                        className={`absolute top-1 left-1 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${
                          pool.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Pool Granular Controls */}
                {pool.enabled && (
                  <div className="p-4 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Delivery Mode</label>
                        <Select
                          value={pool.deliveryMode}
                          onChange={(e) => updatePool(poolKey, 'deliveryMode', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
                        >
                          <option value="one_at_a_time">One-at-a-Time (Sequential)</option>
                          <option value="broadcast">Broadcast (All Eligible)</option>
                        </Select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">
                          Response Timeout (sec)
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={600}
                          value={pool.responseTimeoutSec}
                          onChange={(e) => updatePool(poolKey, 'responseTimeoutSec', Number(e.target.value) || 30)}
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">
                          Max Candidates to Try
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={pool.maxCandidates}
                          onChange={(e) => updatePool(poolKey, 'maxCandidates', Number(e.target.value) || 5)}
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Service Match Level</label>
                        <Select
                          value={pool.matchLevel}
                          onChange={(e) => updatePool(poolKey, 'matchLevel', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
                        >
                          <option value="sub_service">Exact Selected Sub-Service</option>
                          <option value="category">Service Category Level</option>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      <Toggle
                        checked={pool.strictServiceMatch}
                        onChange={(val) => updatePool(poolKey, 'strictServiceMatch', val)}
                        label="Strict Service Match"
                        description="Only notify professionals who selected this exact service."
                      />
                      <Toggle
                        checked={pool.requireOnline}
                        onChange={(val) => updatePool(poolKey, 'requireOnline', val)}
                        label="Require Online Status"
                        description="Skip offline or unavailable accounts."
                      />
                      <Toggle
                        checked={pool.excludeBusy}
                        onChange={(val) => updatePool(poolKey, 'excludeBusy', val)}
                        label="Exclude Busy / Overloaded"
                        description={`Skip if active bookings >= ${pool.maxActiveJobs || 3}.`}
                      />

                      {poolKey === 'vendor' && (
                        <>
                          <Toggle
                            checked={pool.requireAvailableVendorEngineer}
                            onChange={(val) => updatePool(poolKey, 'requireAvailableVendorEngineer', val)}
                            label="Require Engineer Under Vendor"
                            description="Vendor must have >= 1 approved vendor engineer."
                            color="purple"
                          />
                          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                            <label className="block text-sm font-semibold text-gray-800 mb-1">
                              Vendor Engineer Dispatch Flow
                            </label>
                            <Select
                              value={pool.vendorAssignmentFlow}
                              onChange={(e) => updatePool('vendor', 'vendorAssignmentFlow', e.target.value)}
                              className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
                            >
                              <option value="vendor_assigns_engineer">Send to Vendor (Vendor assigns engineer)</option>
                              <option value="direct_to_vendor_engineer">Send directly to Vendor&apos;s Engineers</option>
                            </Select>
                          </div>
                        </>
                      )}

                      {poolKey === 'worker' && (
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                          <label className="block text-sm font-semibold text-gray-800 mb-1">
                            Field Worker Scope
                          </label>
                          <Select
                            value={pool.workerScope}
                            onChange={(e) => updatePool('worker', 'workerScope', e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
                          >
                            <option value="all">All Approved Field Workers</option>
                            <option value="independent_only">Independent Field Workers Only</option>
                            <option value="vendor_linked_only">Vendor-Linked Field Workers Only</option>
                          </Select>
                        </div>
                      )}

                      {pool.excludeBusy && (
                        <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                          <label className="block text-sm font-semibold text-gray-800 mb-1">
                            Max Active Jobs Per Person
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={pool.maxActiveJobs || 3}
                            onChange={(e) => updatePool(poolKey, 'maxActiveJobs', Number(e.target.value) || 3)}
                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Radius & Fallback Rules */}
      <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 space-y-4">
        <h3 className="text-base font-bold text-gray-900">3. Search Radius & Fallback When Nobody Accepts</h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Initial Search Radius (km)</label>
            <input
              type="number"
              min={1}
              max={3000}
              value={form.initialRadiusKm}
              onChange={(e) => setForm((p) => ({ ...p, initialRadiusKm: Number(e.target.value) || 10 }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Radius Expansion Step (km)</label>
            <input
              type="number"
              min={1}
              max={1000}
              value={form.radiusStepKm}
              onChange={(e) => setForm((p) => ({ ...p, radiusStepKm: Number(e.target.value) || 15 }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">Max Search Radius (km)</label>
            <input
              type="number"
              min={1}
              max={3000}
              value={form.maxRadiusKm}
              onChange={(e) => setForm((p) => ({ ...p, maxRadiusKm: Number(e.target.value) || 50 }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
            <label className="block text-sm font-semibold text-gray-800 mb-1">
              If No Matching Candidate Found
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Example: Only Engineers enabled and 0 engineers match this service.
            </p>
            <Select
              value={form.fallbackOnNoMatch}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  fallbackOnNoMatch: e.target.value,
                  adminFallbackEnabled: e.target.value === 'admin_queue'
                }))
              }
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
            >
              <option value="admin_queue">Send to Admin Queue (Recommended)</option>
              <option value="auto_cancel">Auto-Cancel & Restore Cart</option>
            </Select>
          </div>

          <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-100">
            <label className="block text-sm font-semibold text-gray-800 mb-1">
              If All Candidates Reject or Timeout
            </label>
            <p className="text-xs text-gray-500 mb-2">
              Action after exhausting all enabled pools and candidate limits.
            </p>
            <Select
              value={form.fallbackOnAllRejected}
              onChange={(e) => setForm((p) => ({ ...p, fallbackOnAllRejected: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
            >
              <option value="admin_queue">Send to Admin Queue (Recommended)</option>
              <option value="auto_cancel">Auto-Cancel & Restore Cart</option>
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BookingDispatchSettings;
