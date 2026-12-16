import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FiTag, FiLoader, FiPlus, FiDownload, FiToggleLeft, FiToggleRight, FiTrash2, FiEdit2, FiX } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import CardShell from '../UserCategories/components/CardShell';
import adminEngineerCouponService from '../../../../services/adminEngineerCouponService';
import { publicCatalogService } from '../../../../services/catalogService';
import { formatCurrency } from '../../utils/adminHelpers';
import Select from '../../components/common/Select';
import Dropdown from '../../components/common/Dropdown';
import PagedBody from '../../components/common/PagedBody';

const emptyCoupon = () => ({
  code: '',
  title: '',
  description: '',
  discountType: 'flat',
  discountValue: 0,
  maxDiscount: 0,
  minAmount: 0,
  usageLimit: 0,
  perUserLimit: 1,
  validFrom: '',
  validTill: '',
  isActive: true,
  autoApply: false,
  isPublic: true,
  applicableUserTypes: ['freelancer', 'vendor_engineer'],
  applicableRegistrationTypes: ['engineer_joining_fee'],
  applicableServices: [],
  applicableLocations: []
});

const emptyBanner = () => ({
  title: '',
  subtitle: '',
  backgroundColor: '#4F46E5',
  textColor: '#FFFFFF',
  linkedCouponCode: '',
  placement: 'engineer_registration_payment',
  validFrom: '',
  validTill: '',
  isActive: true,
  priority: 0
});

const toInputDate = (d) => {
  if (!d) return '';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
};

const fromInputDate = (v) => {
  if (!v) return null;
  const dt = new Date(v);
  return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
};

const USAGE_PRESETS = new Set([0, 25, 50, 100, 250, 500]);

const userScopeKey = (types = []) => {
  const arr = Array.isArray(types) ? types : [];
  if (arr.length === 1 && arr[0] === 'freelancer') return 'freelancer';
  if (arr.length === 1 && arr[0] === 'vendor_engineer') return 'vendor_engineer';
  return 'both';
};

const userTypesFromScope = (scope) => {
  if (scope === 'freelancer') return ['freelancer'];
  if (scope === 'vendor_engineer') return ['vendor_engineer'];
  return ['freelancer', 'vendor_engineer'];
};

const ModalToggle = ({ checked, onChange, label, hint }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    aria-pressed={Boolean(checked)}
    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors ${
      checked ? 'bg-indigo-50/70 border-indigo-200' : 'bg-gray-50 border-gray-200'
    }`}
  >
    <div className="min-w-0">
      <p className="text-xs font-semibold text-gray-800 leading-tight">{label}</p>
      {hint && <p className="text-[11px] text-gray-500 leading-tight mt-0.5">{hint}</p>}
    </div>
    <span className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${checked ? 'bg-[#4F46E5]' : 'bg-gray-300'}`}>
      <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow-sm transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </span>
  </button>
);

const EngineerCoupons = () => {
  const [tab, setTab] = useState('coupons');
  const [loading, setLoading] = useState(true);
  const [coupons, setCoupons] = useState([]);
  const [banners, setBanners] = useState([]);
  const [categories, setCategories] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [couponModal, setCouponModal] = useState(null);
  const [bannerModal, setBannerModal] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, bRes, aRes, catRes] = await Promise.all([
        adminEngineerCouponService.listCoupons(),
        adminEngineerCouponService.listBanners(),
        adminEngineerCouponService.getAnalytics(),
        publicCatalogService.getCategories().catch(() => null)
      ]);
      if (cRes.success) setCoupons(cRes.data || []);
      if (bRes.success) setBanners(bRes.data || []);
      if (aRes.success) setAnalytics(aRes.data);
      if (catRes?.success && Array.isArray(catRes.categories)) {
        setCategories(catRes.categories);
      }
    } catch {
      toast.error('Failed to load coupon data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const summary = analytics?.summary;

  const openCreateCoupon = () => setCouponModal({ mode: 'create', customUsage: false, form: emptyCoupon() });
  const openEditCoupon = (c) => {
    const limitNum = Number(c.usageLimit) || 0;
    setCouponModal({
      mode: 'edit',
      id: c._id,
      customUsage: !USAGE_PRESETS.has(limitNum),
      form: {
        ...emptyCoupon(),
        ...c,
        applicableServices: Array.isArray(c.applicableServices) ? c.applicableServices : [],
        applicableLocations: (c.applicableLocations || []).join(', '),
        validFrom: toInputDate(c.validFrom),
        validTill: toInputDate(c.validTill)
      }
    });
  };

  const saveCoupon = async () => {
    const f = couponModal?.form;
    if (!f?.code?.trim()) {
      toast.error('Coupon code is required');
      return;
    }
    const discountNum = Number(f.discountValue) || 0;
    if (discountNum < 0) {
      toast.error('Discount value cannot be negative');
      return;
    }
    if (f.discountType === 'percentage' && discountNum > 100) {
      toast.error('Percentage discount cannot exceed 100%');
      return;
    }
    if (f.validFrom && f.validTill && new Date(f.validTill) <= new Date(f.validFrom)) {
      toast.error('Valid till must be after valid from');
      return;
    }

    setSaving(true);
    try {
      const cleanFields = { ...f };
      ['_id', '__v', 'createdAt', 'updatedAt', 'usedCount', 'createdBy'].forEach((k) => delete cleanFields[k]);
      const payload = {
        ...cleanFields,
        code: f.code.trim().toUpperCase(),
        discountValue: discountNum,
        maxDiscount: f.discountType === 'percentage' ? (Number(f.maxDiscount) || 0) : 0,
        minAmount: Math.max(0, Number(f.minAmount) || 0),
        usageLimit: Math.max(0, Number(f.usageLimit) || 0),
        perUserLimit: Math.max(0, Number(f.perUserLimit ?? 1)),
        validFrom:
          couponModal.mode === 'create' && !f.validFrom
            ? new Date().toISOString()
            : fromInputDate(f.validFrom) || undefined,
        validTill: fromInputDate(f.validTill),
        applicableServices: Array.isArray(f.applicableServices)
          ? f.applicableServices.map((s) => String(s).trim()).filter(Boolean)
          : String(f.applicableServices || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        applicableLocations: String(f.applicableLocations || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        applicableRegistrationTypes: ['engineer_joining_fee'],
        applicableUserTypes:
          Array.isArray(f.applicableUserTypes) && f.applicableUserTypes.length
            ? f.applicableUserTypes
            : ['freelancer', 'vendor_engineer']
      };
      const res =
        couponModal.mode === 'edit'
          ? await adminEngineerCouponService.updateCoupon(couponModal.id, payload)
          : await adminEngineerCouponService.createCoupon(payload);
      if (res.success) {
        toast.success(couponModal.mode === 'edit' ? 'Coupon updated' : 'Coupon created');
        setCouponModal(null);
        loadAll();
      } else {
        toast.error(res.message || 'Save failed');
      }
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const toggleCoupon = async (id) => {
    try {
      const res = await adminEngineerCouponService.toggleCoupon(id);
      if (res.success) {
        setCoupons((prev) => prev.map((c) => (c._id === id ? res.data : c)));
      }
    } catch {
      toast.error('Toggle failed');
    }
  };

  const deleteCoupon = async (id) => {
    if (!window.confirm('Delete this coupon?')) return;
    try {
      const res = await adminEngineerCouponService.deleteCoupon(id);
      if (res.success) {
        toast.success('Deleted');
        loadAll();
      }
    } catch {
      toast.error('Delete failed');
    }
  };

  const openCreateBanner = () => setBannerModal({ mode: 'create', form: emptyBanner() });
  const openEditBanner = (b) =>
    setBannerModal({
      mode: 'edit',
      id: b._id,
      form: {
        ...emptyBanner(),
        ...b,
        validFrom: toInputDate(b.validFrom),
        validTill: toInputDate(b.validTill)
      }
    });

  const saveBanner = async () => {
    if (!bannerModal?.form?.title?.trim()) {
      toast.error('Banner title is required');
      return;
    }
    setSaving(true);
    try {
      const f = bannerModal.form;
      const cleanBanner = { ...f };
      ['_id', '__v', 'createdAt', 'updatedAt'].forEach((k) => delete cleanBanner[k]);
      const payload = {
        ...cleanBanner,
        priority: Number(f.priority) || 0,
        validFrom: fromInputDate(f.validFrom) || undefined,
        validTill: fromInputDate(f.validTill),
        linkedCouponCode: f.linkedCouponCode ? String(f.linkedCouponCode).toUpperCase().trim() : ''
      };
      const res =
        bannerModal.mode === 'edit'
          ? await adminEngineerCouponService.updateBanner(bannerModal.id, payload)
          : await adminEngineerCouponService.createBanner(payload);
      if (res.success) {
        toast.success('Banner saved');
        setBannerModal(null);
        loadAll();
      }
    } catch {
      toast.error('Banner save failed');
    } finally {
      setSaving(false);
    }
  };

  const deleteBanner = async (id) => {
    if (!window.confirm('Delete this banner?')) return;
    try {
      await adminEngineerCouponService.deleteBanner(id);
      toast.success('Banner deleted');
      loadAll();
    } catch {
      toast.error('Delete failed');
    }
  };

  const exportCsv = async () => {
    try {
      await adminEngineerCouponService.exportRedemptions();
    } catch {
      toast.error('Export failed');
    }
  };

  const tabBtn = (key, label) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
        tab === key ? 'bg-[#4F46E5] text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      }`}
    >
      {label}
    </button>
  );

  const couponRows = useMemo(() => coupons, [coupons]);

  const serviceOptions = useMemo(() => {
    const map = new Map();
    categories.forEach((cat) => {
      const value = cat.slug || cat.title;
      if (value && !map.has(value)) {
        map.set(value, { value, label: cat.title });
      }
    });
    const selected = Array.isArray(couponModal?.form?.applicableServices) ? couponModal.form.applicableServices : [];
    selected.forEach((val) => {
      if (val && !map.has(val)) {
        map.set(val, { value: val, label: val });
      }
    });
    return Array.from(map.values());
  }, [categories, couponModal?.form?.applicableServices]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tabBtn('coupons', 'Coupons')}
        {tabBtn('banners', 'Offer banners')}
        {tabBtn('analytics', 'Analytics')}
      </div>

      {tab === 'coupons' && (
        <CardShell icon={FiTag} title="Engineer registration coupons" subtitle="Joining fee offers — no code deploys required">
          <div className="flex justify-end mb-4">
            <button
              type="button"
              onClick={openCreateCoupon}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#4F46E5] text-white rounded-xl font-semibold text-sm"
            >
              <FiPlus /> New coupon
            </button>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12 text-gray-500">
              <FiLoader className="animate-spin mr-2" /> Loading…
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b">
                    <th className="py-2 pr-4">Code</th>
                    <th className="py-2 pr-4">Discount</th>
                    <th className="py-2 pr-4">Usage</th>
                    <th className="py-2 pr-4">Schedule</th>
                    <th className="py-2 pr-4">Flags</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <PagedBody>
                  {couponRows.map((c) => (
                    <tr key={c._id} className="border-b border-gray-50">
                      <td className="py-3 pr-4 font-mono font-bold">{c.code}</td>
                      <td className="py-3 pr-4">
                        {c.discountType === 'percentage'
                          ? `${c.discountValue}%`
                          : formatCurrency(c.discountValue)}
                        {c.maxDiscount > 0 && c.discountType === 'percentage' && (
                          <span className="text-gray-400 text-xs block">max {formatCurrency(c.maxDiscount)}</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {c.usedCount || 0}
                        {c.usageLimit > 0 ? ` / ${c.usageLimit}` : ' / ∞'}
                      </td>
                      <td className="py-3 pr-4 text-xs text-gray-600">
                        {c.validFrom ? new Date(c.validFrom).toLocaleDateString() : '—'} →{' '}
                        {c.validTill ? new Date(c.validTill).toLocaleDateString() : 'No end'}
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {c.autoApply && <span className="mr-1 px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded">Auto</span>}
                        {!c.isPublic && <span className="px-1.5 py-0.5 bg-gray-200 rounded">Private</span>}
                      </td>
                      <td className="py-3">
                        <div className="flex items-center gap-2">
                          <button type="button" onClick={() => toggleCoupon(c._id)} className="text-gray-600" title="Toggle active">
                            {c.isActive ? <FiToggleRight className="w-6 h-6 text-green-600" /> : <FiToggleLeft className="w-6 h-6" />}
                          </button>
                          <button type="button" onClick={() => openEditCoupon(c)} className="text-blue-600">
                            <FiEdit2 />
                          </button>
                          <button type="button" onClick={() => deleteCoupon(c._id)} className="text-red-600">
                            <FiTrash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!couponRows.length && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-500">
                        No coupons yet. Create one to show offers on engineer signup.
                      </td>
                    </tr>
                  )}
                </PagedBody>
              </table>
            </div>
          )}
        </CardShell>
      )}

      {tab === 'banners' && (
        <CardShell icon={FiTag} title="Payment step banners" subtitle="Shown on engineer joining fee screen">
          <div className="flex justify-end mb-4">
            <button type="button" onClick={openCreateBanner} className="inline-flex items-center gap-2 px-4 py-2 bg-[#4F46E5] text-white rounded-xl font-semibold text-sm">
              <FiPlus /> New banner
            </button>
          </div>
          <div className="space-y-3">
            {banners.map((b) => (
              <div key={b._id} className="flex items-center justify-between border rounded-xl p-4">
                <div>
                  <p className="font-bold">{b.title}</p>
                  <p className="text-sm text-gray-500">{b.subtitle}</p>
                  <p className="text-xs text-gray-400 mt-1">Priority {b.priority} · {b.isActive ? 'Active' : 'Inactive'}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => openEditBanner(b)} className="text-blue-600 p-2">
                    <FiEdit2 />
                  </button>
                  <button type="button" onClick={() => deleteBanner(b._id)} className="text-red-600 p-2">
                    <FiTrash2 />
                  </button>
                </div>
              </div>
            ))}
            {!banners.length && !loading && <p className="text-gray-500 text-center py-6">No banners configured.</p>}
          </div>
        </CardShell>
      )}

      {tab === 'analytics' && (
        <CardShell icon={FiTag} title="Redemption analytics">
          <div className="flex justify-end mb-4">
            <button type="button" onClick={exportCsv} className="inline-flex items-center gap-2 px-4 py-2 border rounded-xl text-sm font-semibold">
              <FiDownload /> Export CSV
            </button>
          </div>
          {summary && (
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-500 uppercase">Redemptions</p>
                <p className="text-2xl font-bold">{summary.redemptions || 0}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-500 uppercase">Total discount</p>
                <p className="text-2xl font-bold">{formatCurrency(summary.totalDiscount || 0)}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs text-gray-500 uppercase">Net revenue</p>
                <p className="text-2xl font-bold">{formatCurrency(summary.totalRevenue || 0)}</p>
              </div>
            </div>
          )}
          <h3 className="font-semibold mb-2">Recent redemptions</h3>
          <div className="overflow-x-auto max-h-96">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2">Date</th>
                  <th className="py-2">Code</th>
                  <th className="py-2">Mobile</th>
                  <th className="py-2">Discount</th>
                  <th className="py-2">Paid</th>
                </tr>
              </thead>
              <PagedBody>
                {(analytics?.recent || []).map((r) => (
                  <tr key={r._id} className="border-b border-gray-50">
                    <td className="py-2">{r.createdAt ? new Date(r.createdAt).toLocaleString() : '—'}</td>
                    <td className="py-2 font-mono">{r.code}</td>
                    <td className="py-2">{r.mobile || '—'}</td>
                    <td className="py-2">{formatCurrency(r.discountAmount)}</td>
                    <td className="py-2">{formatCurrency(r.finalAmount)}</td>
                  </tr>
                ))}
              </PagedBody>
            </table>
          </div>
        </CardShell>
      )}

      {couponModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-gray-100 overflow-hidden">
            {/* Sticky Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/60">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {couponModal.mode === 'edit' ? 'Edit coupon' : 'Create engineer coupon'}
                </h3>
                <p className="text-xs text-gray-500">Joining fee discount rule for registering engineers</p>
              </div>
              <button
                type="button"
                onClick={() => setCouponModal(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Multi-Column Body */}
            <div className="p-5 overflow-y-auto space-y-4 text-sm">
              {/* Row 1: Identity & Engineer Eligibility */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <label className="block sm:col-span-4">
                  <span className="text-xs font-semibold text-gray-700">Coupon Code *</span>
                  <input
                    type="text"
                    placeholder="e.g. WBI100"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-gray-100"
                    value={couponModal.form.code}
                    onChange={(e) =>
                      setCouponModal((m) => ({
                        ...m,
                        form: { ...m.form, code: e.target.value.toUpperCase() }
                      }))
                    }
                    disabled={couponModal.mode === 'edit'}
                  />
                </label>

                <label className="block sm:col-span-4">
                  <span className="text-xs font-semibold text-gray-700">Title</span>
                  <input
                    type="text"
                    placeholder="e.g. Welcome Bonus"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.title}
                    onChange={(e) =>
                      setCouponModal((m) => ({
                        ...m,
                        form: { ...m.form, title: e.target.value }
                      }))
                    }
                  />
                </label>

                <div className="sm:col-span-4">
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Applicable Engineers</span>
                  <Select
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    value={userScopeKey(couponModal.form.applicableUserTypes)}
                    onChange={(e) =>
                      setCouponModal((m) => ({
                        ...m,
                        form: { ...m.form, applicableUserTypes: userTypesFromScope(e.target.value) }
                      }))
                    }
                  >
                    <option value="both">All Engineers (Both)</option>
                    <option value="freelancer">Independent Engineers Only</option>
                    <option value="vendor_engineer">Vendor Engineers Only</option>
                  </Select>
                </div>
              </div>

              {/* Row 2: Discount Pricing */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 p-3.5 rounded-xl bg-gray-50/80 border border-gray-100">
                <div className="col-span-2 sm:col-span-3">
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Discount Type</span>
                  <Select
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    value={couponModal.form.discountType}
                    onChange={(e) =>
                      setCouponModal((m) => ({
                        ...m,
                        form: {
                          ...m.form,
                          discountType: e.target.value,
                          maxDiscount: e.target.value === 'flat' ? 0 : m.form.maxDiscount
                        }
                      }))
                    }
                  >
                    <option value="flat">Flat (₹)</option>
                    <option value="percentage">Percentage (%)</option>
                  </Select>
                </div>

                <label className="block sm:col-span-3">
                  <span className="text-xs font-semibold text-gray-700">
                    {couponModal.form.discountType === 'percentage' ? 'Discount (%)' : 'Discount Value (₹)'}
                  </span>
                  <input
                    type="number"
                    min="0"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.discountValue}
                    onChange={(e) =>
                      setCouponModal((m) => ({ ...m, form: { ...m.form, discountValue: e.target.value } }))
                    }
                  />
                </label>

                <label className="block sm:col-span-3">
                  <span className="text-xs font-semibold text-gray-700">Max Cap (₹)</span>
                  <input
                    type="number"
                    min="0"
                    placeholder={couponModal.form.discountType === 'flat' ? 'N/A for Flat' : '0 = no cap'}
                    disabled={couponModal.form.discountType === 'flat'}
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white disabled:bg-gray-100 disabled:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.discountType === 'flat' ? '' : couponModal.form.maxDiscount}
                    onChange={(e) =>
                      setCouponModal((m) => ({ ...m, form: { ...m.form, maxDiscount: e.target.value } }))
                    }
                  />
                </label>

                <label className="block col-span-2 sm:col-span-3">
                  <span className="text-xs font-semibold text-gray-700">Min Fee Amount (₹)</span>
                  <input
                    type="number"
                    min="0"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.minAmount}
                    onChange={(e) =>
                      setCouponModal((m) => ({ ...m, form: { ...m.form, minAmount: e.target.value } }))
                    }
                  />
                </label>
              </div>

              {/* Row 3: Limits & Schedule */}
              <div className="grid grid-cols-2 sm:grid-cols-12 gap-3">
                <div className="col-span-2 sm:col-span-3">
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Total Usage Limit</span>
                  <Select
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    value={couponModal.customUsage ? 'custom' : String(Number(couponModal.form.usageLimit) || 0)}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === 'custom') {
                        setCouponModal((m) => ({ ...m, customUsage: true }));
                      } else {
                        setCouponModal((m) => ({
                          ...m,
                          customUsage: false,
                          form: { ...m.form, usageLimit: Number(v) }
                        }));
                      }
                    }}
                  >
                    <option value="0">Unlimited</option>
                    <option value="25">25 uses</option>
                    <option value="50">50 uses</option>
                    <option value="100">100 uses</option>
                    <option value="250">250 uses</option>
                    <option value="500">500 uses</option>
                    <option value="custom">Custom limit...</option>
                  </Select>
                  {couponModal.customUsage && (
                    <input
                      type="number"
                      min="0"
                      placeholder="Enter custom limit"
                      className="mt-1.5 w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      value={couponModal.form.usageLimit}
                      onChange={(e) =>
                        setCouponModal((m) => ({ ...m, form: { ...m.form, usageLimit: e.target.value } }))
                      }
                    />
                  )}
                </div>

                <div className="col-span-2 sm:col-span-3">
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Per-User Limit</span>
                  <Select
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    value={String(Number(couponModal.form.perUserLimit ?? 1))}
                    onChange={(e) =>
                      setCouponModal((m) => ({ ...m, form: { ...m.form, perUserLimit: Number(e.target.value) } }))
                    }
                  >
                    <option value="1">1 use per engineer</option>
                    <option value="2">2 uses per engineer</option>
                    <option value="3">3 uses per engineer</option>
                    <option value="5">5 uses per engineer</option>
                    <option value="0">Unlimited per user</option>
                  </Select>
                </div>

                <label className="block sm:col-span-3">
                  <span className="text-xs font-semibold text-gray-700">Valid From</span>
                  <input
                    type="datetime-local"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.validFrom}
                    onChange={(e) => setCouponModal((m) => ({ ...m, form: { ...m.form, validFrom: e.target.value } }))}
                  />
                </label>

                <label className="block sm:col-span-3">
                  <span className="text-xs font-semibold text-gray-700">Valid Till (Optional)</span>
                  <input
                    type="datetime-local"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-2.5 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.validTill}
                    onChange={(e) => setCouponModal((m) => ({ ...m, form: { ...m.form, validTill: e.target.value } }))}
                  />
                </label>
              </div>

              {/* Row 4: Services Dropdown & Locations */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Services Scope</span>
                  <Dropdown
                    multiple
                    label="Select applicable services"
                    placeholder="All Services (no restriction)"
                    value={Array.isArray(couponModal.form.applicableServices) ? couponModal.form.applicableServices : []}
                    options={serviceOptions}
                    onChange={(val) => {
                      setCouponModal((m) => {
                        const prev = Array.isArray(m.form.applicableServices) ? m.form.applicableServices : [];
                        const next = prev.includes(val) ? prev.filter((item) => item !== val) : [...prev, val];
                        return { ...m, form: { ...m.form, applicableServices: next } };
                      });
                    }}
                    triggerClassName="w-full px-3 py-2 text-sm text-left bg-white border border-gray-200 rounded-lg hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <label className="block sm:col-span-6">
                  <span className="text-xs font-semibold text-gray-700">Locations (Optional Cities/States)</span>
                  <input
                    placeholder="e.g. Indore, Bhopal (empty = all)"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={couponModal.form.applicableLocations}
                    onChange={(e) =>
                      setCouponModal((m) => ({ ...m, form: { ...m.form, applicableLocations: e.target.value } }))
                    }
                  />
                </label>
              </div>

              {/* Row 5: Status Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <ModalToggle
                  checked={couponModal.form.isActive}
                  onChange={(val) => setCouponModal((m) => ({ ...m, form: { ...m.form, isActive: val } }))}
                  label="Active"
                  hint="Coupon can be redeemed"
                />
                <ModalToggle
                  checked={couponModal.form.autoApply}
                  onChange={(val) => setCouponModal((m) => ({ ...m, form: { ...m.form, autoApply: val } }))}
                  label="Auto Apply"
                  hint="Apply automatically at checkout"
                />
                <ModalToggle
                  checked={couponModal.form.isPublic}
                  onChange={(val) => setCouponModal((m) => ({ ...m, form: { ...m.form, isPublic: val } }))}
                  label="Public"
                  hint="Show on engineer signup screen"
                />
              </div>
            </div>

            {/* Sticky Modal Footer */}
            <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-gray-100 bg-gray-50/60">
              <button
                type="button"
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-100"
                onClick={() => setCouponModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
                onClick={saveCoupon}
              >
                {saving ? 'Saving…' : couponModal.mode === 'edit' ? 'Save Changes' : 'Create Coupon'}
              </button>
            </div>
          </div>
        </div>
      )}

      {bannerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-gray-100 overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/60">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  {bannerModal.mode === 'edit' ? 'Edit banner' : 'New offer banner'}
                </h3>
                <p className="text-xs text-gray-500">Shown on engineer joining payment step</p>
              </div>
              <button
                type="button"
                onClick={() => setBannerModal(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-200/60"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-sm">
              {/* Live Banner Preview */}
              <div
                className="rounded-xl p-3 border border-gray-200/60"
                style={{
                  backgroundColor: bannerModal.form.backgroundColor || '#4F46E5',
                  color: bannerModal.form.textColor || '#FFFFFF'
                }}
              >
                <p className="text-sm font-bold">{bannerModal.form.title || 'Banner Title Preview'}</p>
                <p className="text-xs opacity-90">{bannerModal.form.subtitle || 'Offer subtitle appears here'}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Title *</span>
                  <input
                    placeholder="e.g. Limited Time Offer"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={bannerModal.form.title || ''}
                    onChange={(e) => setBannerModal((m) => ({ ...m, form: { ...m.form, title: e.target.value } }))}
                  />
                </label>

                <div>
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Linked Coupon</span>
                  <Select
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    value={bannerModal.form.linkedCouponCode || ''}
                    onChange={(e) =>
                      setBannerModal((m) => ({ ...m, form: { ...m.form, linkedCouponCode: e.target.value } }))
                    }
                  >
                    <option value="">None (No linked coupon)</option>
                    {coupons.map((c) => (
                      <option key={c._id} value={c.code}>
                        {c.code}{c.title ? ` — ${c.title}` : ''}
                      </option>
                    ))}
                  </Select>
                </div>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-gray-700">Subtitle</span>
                  <input
                    placeholder="e.g. Get ₹100 off joining fee today"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={bannerModal.form.subtitle || ''}
                    onChange={(e) => setBannerModal((m) => ({ ...m, form: { ...m.form, subtitle: e.target.value } }))}
                  />
                </label>

                <div>
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Background Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      className="w-10 h-9 rounded-lg border border-gray-200 cursor-pointer p-0.5 bg-white"
                      value={bannerModal.form.backgroundColor || '#4F46E5'}
                      onChange={(e) =>
                        setBannerModal((m) => ({ ...m, form: { ...m.form, backgroundColor: e.target.value } }))
                      }
                    />
                    <input
                      className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono"
                      value={bannerModal.form.backgroundColor || ''}
                      onChange={(e) =>
                        setBannerModal((m) => ({ ...m, form: { ...m.form, backgroundColor: e.target.value } }))
                      }
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-gray-700 mb-1">Text Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      className="w-10 h-9 rounded-lg border border-gray-200 cursor-pointer p-0.5 bg-white"
                      value={bannerModal.form.textColor || '#FFFFFF'}
                      onChange={(e) =>
                        setBannerModal((m) => ({ ...m, form: { ...m.form, textColor: e.target.value } }))
                      }
                    />
                    <input
                      className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm font-mono"
                      value={bannerModal.form.textColor || ''}
                      onChange={(e) =>
                        setBannerModal((m) => ({ ...m, form: { ...m.form, textColor: e.target.value } }))
                      }
                    />
                  </div>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Display Priority</span>
                  <input
                    type="number"
                    className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    value={bannerModal.form.priority}
                    onChange={(e) => setBannerModal((m) => ({ ...m, form: { ...m.form, priority: e.target.value } }))}
                  />
                </label>

                <div className="flex items-end">
                  <div className="w-full">
                    <ModalToggle
                      checked={bannerModal.form.isActive}
                      onChange={(val) => setBannerModal((m) => ({ ...m, form: { ...m.form, isActive: val } }))}
                      label="Active Banner"
                      hint="Visible on payment screen"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-3.5 border-t border-gray-100 bg-gray-50/60">
              <button
                type="button"
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-100"
                onClick={() => setBannerModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#4F46E5] hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
                onClick={saveBanner}
              >
                {saving ? 'Saving…' : 'Save Banner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default EngineerCoupons;
