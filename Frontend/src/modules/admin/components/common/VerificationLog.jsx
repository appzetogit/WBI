import React, { useState } from 'react';
import { FiDownload, FiRefreshCw, FiSearch, FiX } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../../../../services/api';
import Select from './Select';
import { Status, Fields } from './VerificationParts';
import { words } from '../../utils/words';
import { Card, Table, Loading, Empty, ErrorBox, Button, Field, Pager } from '../../pages/ControlCenter/ui';
import { useApi, act, errMsg, when, inputCls } from '../../pages/ControlCenter/helpers';

const PAGE_SIZE = 20;
const VerificationLog = ({ config }) => {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const filters = { status: status || undefined, [config.searchKey]: search || undefined };
  const list = useApi(config.url, { page, limit: PAGE_SIZE, ...filters });
  const items = list.data?.items || [];
  const total = list.data?.total || 0;

  const refilter = (apply) => { apply(); setPage(1); setSelected(null); };
  const open = async (id) => {
    try {
      setSelected((await api.get(`${config.url}/${id}`)).data?.data || null);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const change = async (id, request, message) => {
    if (await act(request, message)) {
      list.reload();
      open(id);
    }
  };
  const override = (id, action) => {
    const reason = window.prompt(`Reason to ${action} this ${config.override} check?`);
    if (reason === null) return; // Cancel means cancel
    change(id, () => api.post(`${config.url}/${id}/override`, { action, reason: reason.trim() }), `${config.override} ${action === 'approve' ? 'approved' : 'rejected'}`);
  };
  const exportCsv = async () => {
    try {
      const res = await api.get(`${config.url}/export`, { params: filters, responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${config.exportName}-${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Export failed');
    }
  };

  return (
    <>
      <Card>
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); refilter(() => setSearch(typed.trim())); }}>
          <div className="w-44">
            <Field label="Status">
              <Select value={status} onChange={(e) => refilter(() => setStatus(e.target.value))} className={inputCls}>
                <option value="">All</option>
                {config.statuses.map((s) => <option key={s} value={s}>{words(s)}</option>)}
              </Select>
            </Field>
          </div>
          <div className="flex-1 min-w-[220px]">
            <Field label={config.searchLabel}>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <Button type="submit"><FiSearch /> Search</Button>
          <Button variant="ghost" onClick={list.reload}><FiRefreshCw className={list.loading ? 'animate-spin' : ''} /> Refresh</Button>
          {config.exportName && <Button variant="ghost" onClick={exportCsv}><FiDownload /> Export CSV</Button>}
        </form>
      </Card>

      <div className={`grid gap-4 items-start ${selected ? 'lg:grid-cols-3' : ''}`}>
        <Card className={selected ? 'lg:col-span-2' : ''} title={`${config.title}${total ? ` (${total})` : ''}`}>
          {list.error ? <ErrorBox error={list.error} onRetry={list.reload} />
            : !list.data ? <Loading />
              : !items.length ? <Empty>No records found.</Empty>
                : <Table rows={items} columns={[...config.columns, { key: 'createdAt', label: 'Checked on', render: (r) => when(r.verifiedAt || r.createdAt) }]} onRowClick={(r) => open(r._id)} />}
          <Pager page={page} pages={Math.ceil(total / PAGE_SIZE)} onPage={(p) => { setPage(p); setSelected(null); }} />
        </Card>

        {selected && (
          <Card title="Details" right={<button type="button" onClick={() => setSelected(null)} aria-label="Close details" className="p-1 rounded hover:bg-gray-100"><FiX /></button>}>
            <div className="space-y-3 text-sm">
              <p className="font-mono font-bold break-all">{config.name(selected)}</p>
              <div className="flex items-center gap-2">
                <Status value={selected.verificationStatus} />
                <span className="text-xs text-gray-500">{selected.attemptCount ?? 0} attempt(s)</span>
              </div>
              {config.extra?.(selected)}
              {selected.errorMessage && <p className="p-2 rounded-lg bg-red-50 text-red-700 text-xs">{selected.errorMessage}</p>}
              {(config.recheck || config.override) && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
                  {config.recheck && <Button onClick={() => change(selected._id, () => api.post(`${config.url}/${selected._id}/reverify`), 'Checked again')}>Check again</Button>}
                  {config.override && <>
                    <Button variant="ghost" onClick={() => override(selected._id, 'approve')}>Approve</Button>
                    <Button variant="danger" onClick={() => override(selected._id, 'reject')}>Reject</Button>
                  </>}
                </div>
              )}
              {selected.attempts?.length > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer font-semibold text-gray-500">Attempt log ({selected.attempts.length})</summary>
                  <ul className="mt-2 space-y-1 max-h-40 overflow-auto">
                    {[...selected.attempts].reverse().map((a, i) => (
                      <li key={i} className="border border-gray-100 rounded-lg px-2 py-1 text-gray-600">{[words(a.status), a.errorCode, a.latencyMs != null && `${a.latencyMs}ms`, when(a.at)].filter(Boolean).join(' · ')}</li>
                    ))}
                  </ul>
                </details>
              )}
              {selected.providerResponse && (
                <details className="text-xs">
                  <summary className="cursor-pointer font-semibold text-gray-500">Raw response</summary>
                  <pre className="mt-2 p-2 bg-gray-50 rounded-lg overflow-auto max-h-60 text-[10px]">{JSON.stringify(selected.providerResponse, null, 2)}</pre>
                </details>
              )}
            </div>
          </Card>
        )}
      </div>
    </>
  );
};

export default VerificationLog;
