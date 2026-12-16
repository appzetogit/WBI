import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Loader2, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getServiceCatalog, requestService, errorMessage } from '../../services/vendorJobsService';

const BADGE = {
  active: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  pending: { label: 'Pending approval', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  suspended: { label: 'Suspended', cls: 'bg-red-50 text-red-700 border-red-200' }
};

const RequestServiceModal = ({ open, initialServiceKey = '', onClose, onSubmitted }) => {
  const [catalog, setCatalog] = useState({ loading: false, error: '', items: [] });
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState('');
  const [selectedSubs, setSelectedSubs] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadCatalog = useCallback(async () => {
    setCatalog((c) => ({ ...c, loading: true, error: '' }));
    try {
      const res = await getServiceCatalog();
      const items = res.data || [];
      setCatalog({ loading: false, error: '', items });
      const preferred =
        (initialServiceKey && items.find((i) => i.serviceKey === initialServiceKey)) ||
        items.find((i) => !i.yourStatus) ||
        items.find((i) => i.yourStatus === 'pending') ||
        null;
      setSelectedKey(preferred ? preferred.serviceKey : '');
      setSelectedSubs(preferred?.yourSubServices || []);
    } catch (err) {
      setCatalog({ loading: false, error: errorMessage(err, 'Could not load WBI service catalog'), items: [] });
    }
  }, [initialServiceKey]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    loadCatalog();
  }, [open, loadCatalog]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog.items;
    return catalog.items.filter((item) =>
      [item.serviceName, item.serviceKey, item.description, ...(item.subServices || []).map((s) => s.name)]
        .some((v) => String(v || '').toLowerCase().includes(q))
    );
  }, [catalog.items, query]);

  const activeItem = useMemo(
    () => catalog.items.find((i) => i.serviceKey === selectedKey) || null,
    [catalog.items, selectedKey]
  );

  if (!open) return null;

  const chooseService = (item) => {
    if (item.yourStatus === 'active' || item.yourStatus === 'suspended') return;
    setSelectedKey(item.serviceKey);
    setSelectedSubs(item.yourSubServices || []);
  };

  const toggleSub = (name) => {
    setSelectedSubs((prev) => (prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!activeItem || activeItem.yourStatus === 'active' || activeItem.yourStatus === 'suspended') return;
    setSubmitting(true);
    try {
      const res = await requestService({ serviceKey: activeItem.serviceKey, subServices: selectedSubs });
      toast.success(res.message || `${activeItem.serviceName} submitted for WBI approval`);
      onSubmitted?.();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not submit service request'));
    } finally {
      setSubmitting(false);
    }
  };

  const canSubmit = Boolean(activeItem && !['active', 'suspended'].includes(activeItem.yourStatus));

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !submitting && onClose()}>
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-gray-900">Apply for a WBI Service</h2>
            <p className="text-xs text-gray-500 mt-0.5">Select a service you offer and optional sub-services. WBI admin will review and approve it.</p>
          </div>
          <button type="button" disabled={submitting} onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={submit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search services or sub-services…"
              className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>

          {catalog.loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading WBI catalog…
            </div>
          ) : catalog.error ? (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
              <span>{catalog.error}</span>
              <button type="button" onClick={loadCatalog} className="px-3 py-1 bg-white border border-red-200 rounded-lg font-bold">Retry</button>
            </div>
          ) : !filtered.length ? (
            <p className="py-8 text-center text-xs text-gray-500">No matching services in the WBI catalog.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-60 overflow-y-auto pr-1">
              {filtered.map((item) => {
                const locked = item.yourStatus === 'active' || item.yourStatus === 'suspended';
                const selected = selectedKey === item.serviceKey;
                const badge = item.yourStatus ? BADGE[item.yourStatus] : null;
                return (
                  <button
                    key={item.serviceKey}
                    type="button"
                    disabled={locked}
                    onClick={() => chooseService(item)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      locked
                        ? 'bg-gray-50 border-gray-100 opacity-65 cursor-not-allowed'
                        : selected
                          ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                          : 'bg-white border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-900 truncate">{item.serviceName}</p>
                        <p className="text-[11px] font-mono text-gray-500">{item.serviceKey}</p>
                      </div>
                      {badge && (
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}>{badge.label}</span>
                      )}
                    </div>
                    {item.description && <p className="text-[11px] text-gray-500 mt-1.5 line-clamp-2">{item.description}</p>}
                  </button>
                );
              })}
            </div>
          )}

          {activeItem && !['active', 'suspended'].includes(activeItem.yourStatus) && (
            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-gray-900">{activeItem.serviceName} ({activeItem.serviceKey})</p>
                  <p className="text-[11px] text-gray-500">
                    {activeItem.subServices.length
                      ? 'Pick specific sub-services you provide (leave blank to apply for the full category).'
                      : 'No sub-services listed — request covers this service category.'}
                  </p>
                </div>
                {activeItem.yourStatus === 'pending' && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Updating pending request</span>
                )}
              </div>

              {activeItem.subServices.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activeItem.subServices.map((sub) => {
                    const checked = selectedSubs.includes(sub.name);
                    return (
                      <button
                        key={sub.key || sub.name}
                        type="button"
                        onClick={() => toggleSub(sub.name)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          checked
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              )}

              {activeItem.requiredSkills?.length > 0 && (
                <p className="text-[11px] text-gray-500">
                  Required engineer skills: <span className="font-medium text-gray-700">{activeItem.requiredSkills.join(', ')}</span>
                </p>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100">
            <button type="button" disabled={submitting} onClick={onClose} className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit || submitting}
              className="px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {activeItem?.yourStatus === 'pending' ? 'Update Request' : 'Submit for Approval'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RequestServiceModal;
