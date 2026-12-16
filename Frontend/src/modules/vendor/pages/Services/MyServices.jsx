import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, AlertTriangle, Ban, Plus, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { PageHeader, RefreshButton, Skeleton, EmptyState, ErrorState, StatCard } from '../../components/ops/OpsUi';
import { formatDate } from '../../components/ops/opsFormat';
import { getMyServices, withdrawServiceRequest, errorMessage } from '../../services/vendorJobsService';
import useVendorBasePath from '../../hooks/useVendorBasePath';
import { useVendorConfig } from '../../context/VendorConfigContext';
import RequestServiceModal from './RequestServiceModal';

const STATUS = {
  active: { label: 'Approved', cls: 'bg-emerald-50 text-emerald-700' },
  pending: { label: 'Pending WBI approval', cls: 'bg-amber-50 text-amber-800' },
  suspended: { label: 'Suspended by WBI', cls: 'bg-red-50 text-red-700' }
};
const READY = {
  ready: { label: 'Receiving jobs', icon: CheckCircle2, cls: 'text-emerald-700' },
  incomplete: { label: 'Not receiving jobs yet', icon: AlertTriangle, cls: 'text-amber-700' },
  blocked: { label: 'Blocked', icon: Ban, cls: 'text-red-700' }
};

/** Services WBI approved or pending for you, and whether routing can send you work for each. */
const MyServices = () => {
  const { basePath } = useVendorBasePath();
  const { refetchConfig } = useVendorConfig() || {};
  const [state, setState] = useState({ loading: true, error: '', data: [], summary: {} });
  const [modal, setModal] = useState({ open: false, serviceKey: '' });
  const [withdrawingKey, setWithdrawingKey] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await getMyServices();
      setState({ loading: false, error: '', data: res.data || [], summary: res.summary || {} });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(err, 'Could not load services') }));
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    const onLiveChange = () => load();
    window.addEventListener('vendor-service-approved', onLiveChange);
    window.addEventListener('vendor-service-suspended', onLiveChange);
    window.addEventListener('vendor-service-rejected', onLiveChange);
    return () => {
      clearTimeout(t);
      window.removeEventListener('vendor-service-approved', onLiveChange);
      window.removeEventListener('vendor-service-suspended', onLiveChange);
      window.removeEventListener('vendor-service-rejected', onLiveChange);
    };
  }, [load]);

  const handleWithdraw = async (s) => {
    if (!window.confirm(`Withdraw your pending request for ${s.serviceName}?`)) return;
    setWithdrawingKey(s.serviceKey);
    try {
      await withdrawServiceRequest(s.serviceKey);
      toast.success(`${s.serviceName} request withdrawn`);
      await load();
      refetchConfig?.();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not withdraw request'));
    } finally {
      setWithdrawingKey('');
    }
  };

  const fixLink = (issue) => {
    if (/service area/i.test(issue)) return <Link to={`${basePath}/services/coverage`} className="underline font-bold">Set coverage</Link>;
    if (/engineer/i.test(issue)) return <Link to={`${basePath}/engineers/skills`} className="underline font-bold">Engineer skills</Link>;
    return null;
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-[1400px] mx-auto">
      <PageHeader
        eyebrow="Services"
        title="My Services"
        subtitle="Select services you provide for WBI admin approval. Routing sends you a job only for an approved service, in an area you cover, when you have a skilled engineer."
        actions={(
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModal({ open: true, serviceKey: '' })}
              className="px-4 py-2 bg-gray-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-gray-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Apply for Service
            </button>
            <RefreshButton onClick={load} spinning={false} />
          </div>
        )}
      />

      {state.loading ? <Skeleton rows={5} /> : state.error ? <ErrorState message={state.error} onRetry={load} /> : !state.data.length ? (
        <EmptyState
          title="No services yet"
          message="Select the services you offer from the WBI catalog and submit them for admin approval."
          action={(
            <button
              type="button"
              onClick={() => setModal({ open: true, serviceKey: '' })}
              className="px-4 py-2 bg-gray-900 text-white rounded-lg text-xs font-bold"
            >
              Apply for a service
            </button>
          )}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Services" value={state.summary.services} />
            <StatCard label="Receiving jobs" value={state.summary.ready} tone="green" />
            <StatCard label="Not ready" value={state.summary.incomplete} tone={state.summary.incomplete ? 'amber' : 'gray'} />
            <StatCard label="Blocked" value={state.summary.blocked} tone={state.summary.blocked ? 'red' : 'gray'} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {state.data.map((s) => {
              const r = READY[s.readiness] || READY.incomplete;
              const Icon = r.icon;
              return (
                <article key={s.serviceKey} className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-gray-900">{s.serviceName}</h2>
                      <p className="text-[11px] font-mono text-gray-500">{s.serviceKey}{s.approvedAt ? ` · approved ${formatDate(s.approvedAt)}` : ''}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${STATUS[s.status]?.cls || ''}`}>{STATUS[s.status]?.label || s.status}</span>
                    </div>
                  </div>
                  <p className={`text-xs font-bold flex items-center gap-1.5 ${r.cls}`}><Icon className="w-4 h-4" /> {r.label}</p>
                  {s.subServices?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {s.subServices.map((sub) => (
                        <span key={sub} className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[11px] font-medium">{sub}</span>
                      ))}
                    </div>
                  )}
                  {s.issues.length > 0 && (
                    <ul className="text-xs space-y-1">
                      {s.issues.map((i) => <li key={i} className="text-gray-700 flex flex-wrap gap-x-2">• {i} {fixLink(i)}</li>)}
                    </ul>
                  )}
                  {s.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setModal({ open: true, serviceKey: s.serviceKey })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 text-[11px] font-bold text-gray-700 hover:bg-gray-50"
                      >
                        <Pencil className="w-3 h-3" /> Edit sub-services
                      </button>
                      <button
                        type="button"
                        disabled={withdrawingKey === s.serviceKey}
                        onClick={() => handleWithdraw(s)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" /> {withdrawingKey === s.serviceKey ? 'Withdrawing…' : 'Withdraw'}
                      </button>
                    </div>
                  )}
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
                    {[['New requests', s.jobs.newRequests], ['Need engineer', s.jobs.waitingForEngineer], ['Active', s.jobs.active], ['Done (30d)', s.jobs.completed30d], ['SLA met (30d)', s.jobs.slaCompliance30d === null ? '—' : `${s.jobs.slaCompliance30d}%`]].map(([l, v]) => (
                      <div key={l} className="bg-gray-50 rounded-lg py-1.5"><p className="text-sm font-extrabold tabular-nums">{v}</p><p className="text-[10px] text-gray-500">{l}</p></div>
                    ))}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-gray-100 p-2.5">
                      <p className="font-bold text-gray-800">Engineers</p>
                      <p className="text-gray-600">{s.engineers.active} active · {s.engineers.available} free now{s.engineers.pending ? ` · ${s.engineers.pending} pending` : ''}</p>
                    </div>
                    <div className="rounded-lg border border-gray-100 p-2.5">
                      <p className="font-bold text-gray-800">Coverage {s.coverage.active ? '' : <span className="text-amber-700">(off)</span>}</p>
                      <p className="text-gray-600 truncate">{s.coverage.areas ? `${s.coverage.cities.length} cities · ${s.coverage.pincodes.length} pincodes` : 'None'}</p>
                    </div>
                  </div>
                  {s.slaRules.length > 0 && (
                    <div className="text-xs">
                      <p className="font-bold text-gray-800 mb-1">SLA</p>
                      <div className="flex flex-wrap gap-1.5">
                        {s.slaRules.map((x) => <span key={x.key} className="px-2 py-1 rounded-lg bg-gray-50 border border-gray-100">{x.label}: respond {x.responseMinutes} min · resolve {x.resolutionHours} h</span>)}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
          <p className="text-xs text-gray-500 flex flex-wrap items-center gap-1.5">
            Want to offer another service?
            <button type="button" onClick={() => setModal({ open: true, serviceKey: '' })} className="underline font-bold text-gray-800">Apply from the WBI catalog</button>
            — WBI admin will review and approve it.
          </p>
        </>
      )}

      <RequestServiceModal
        open={modal.open}
        initialServiceKey={modal.serviceKey}
        onClose={() => setModal({ open: false, serviceKey: '' })}
        onSubmitted={() => {
          load();
          refetchConfig?.();
        }}
      />
    </div>
  );
};

export default MyServices;
