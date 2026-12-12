import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiChevronDown, FiDownload, FiPlus, FiSave, FiSearch, FiTrash2 } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import adminVendorSupportService from '../../../../services/adminVendorSupportService';
import { Page, Card, Table, Badge, Loading, Empty, ErrorBox, Button, Field, Tabs, Pager } from '../ControlCenter/ui';
import { useApi, act, errMsg, when, inputCls, statusTone } from '../ControlCenter/helpers';

const SECTION_KEYS = [
  ['categories', 'Categories'],
  ['priorities', 'Priorities'],
  ['statuses', 'Statuses'],
  ['workflow', 'Workflow'],
  ['slaRules', 'SLA Rules'],
  ['assignmentRules', 'Assignment'],
  ['escalationMatrix', 'Escalation'],
  ['departments', 'Departments'],
  ['tags', 'Tags'],
  ['knowledgeBase', 'Knowledge Base'],
  ['notificationTemplates', 'Notifications'],
  ['rolePermissions', 'Permissions'],
  ['customFields', 'Custom Fields']
];

const emptyItem = (section) => {
  if (section === 'workflow') {
    return { from: 'open', to: 'assigned', action: 'assign', label: 'Assign', allowedRoles: ['admin', 'support_executive', 'manager'] };
  }
  if (section === 'slaRules') {
    return { code: `sla_${Date.now()}`, label: 'New SLA', priorityCode: 'medium', firstResponseMinutes: 60, resolutionMinutes: 1440, isActive: true };
  }
  if (section === 'escalationMatrix') {
    return { level: 1, afterMinutes: 60, escalateToRole: 'manager', notifyChannels: ['email', 'push'] };
  }
  if (section === 'rolePermissions') {
    return { role: 'vendor', canCreate: true, canComment: true, canClose: true, canReopen: true };
  }
  if (section === 'customFields') {
    return { key: `field_${Date.now()}`, label: 'New Field', type: 'text', required: false, isActive: true, options: [] };
  }
  if (section === 'knowledgeBase') {
    return { code: `kb_${Date.now()}`, title: 'New Article', summary: '', isActive: true, isPublic: true, sortOrder: 0 };
  }
  if (section === 'notificationTemplates') {
    return { code: `tpl_${Date.now()}`, event: 'ticket.updated', channel: 'email', subject: '', body: '', isActive: true };
  }
  if (section === 'assignmentRules') {
    return { code: `assign_${Date.now()}`, label: 'New Rule', priority: 0, match: {}, strategy: 'least_open', isActive: true };
  }
  if (section === 'departments') {
    return { code: `dept_${Date.now()}`, label: 'New Department', teamCodes: [], isActive: true };
  }
  return { code: `item_${Date.now()}`, label: 'New Item', isActive: true, sortOrder: 0, color: '#64748b' };
};

const words = (s) => String(s || '—').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase());
const PRIORITY_TONE = { urgent: 'red', high: 'amber', medium: 'blue', low: 'gray' };
const PAGE_SIZE = 20;

/* ---------- Tickets ---------- */

const Tickets = ({ workflow }) => {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useApi('/admin/vendor-support/tickets', { page, limit: PAGE_SIZE, status: status || undefined, search: search || undefined });
  const stats = list.raw?.stats || [];
  const all = stats.reduce((n, s) => n + s.count, 0);

  // The server rejects actions that don't fit the ticket's status, so only offer the ones that do
  const actionsFor = (ticket) => workflow.filter((w) => String(w.from).toLowerCase() === String(ticket.status).toLowerCase());

  const run = async (ticket, step) => {
    let message;
    if (step.requiresComment) {
      message = window.prompt(`${step.label}: add a comment for ${ticket.ticketCode} (required)`);
      if (message === null) return;
      if (!message.trim()) { toast.error('A comment is required'); return; }
    }
    setBusy(true);
    if (await act(() => adminVendorSupportService.transition(ticket._id, { action: step.action, message: message?.trim() }).then((data) => ({ data })), 'Ticket updated')) await list.reload();
    setBusy(false);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs items={[['', 'All', all], ...stats.map((s) => [s._id, words(s._id), s.count])]} value={status}
          onChange={(k) => { setStatus(k); setPage(1); }} />
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(typed.trim()); setPage(1); }}>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Code or subject" aria-label="Search tickets" className={`${inputCls} !w-56`} />
          <Button type="submit"><FiSearch /> Search</Button>
          <Button variant="ghost" onClick={() => adminVendorSupportService.exportTickets().catch(() => toast.error('Export failed'))}><FiDownload /> Export CSV</Button>
        </form>
      </div>
      <Card>
        {list.error ? <ErrorBox error={list.error} onRetry={list.reload} />
          : !list.data ? <Loading />
            : !list.data.length ? <Empty>No tickets found.</Empty> : (
              <Table rows={list.data} columns={[
                { key: 'ticketCode', label: 'Ticket', render: (t) => <><div className="font-semibold text-gray-900">{t.subject}</div><div className="font-mono text-xs text-gray-400">{t.ticketCode}</div></> },
                { key: 'vendor', label: 'Vendor', render: (t) => t.vendorId?.businessName || t.vendorId?.name || '—' },
                { key: 'status', label: 'Status', render: (t) => <Badge tone={statusTone(t.status)}>{words(t.status)}</Badge> },
                { key: 'priority', label: 'Priority', render: (t) => <Badge tone={PRIORITY_TONE[t.priority] || 'gray'}>{words(t.priority)}</Badge> },
                { key: 'updatedAt', label: 'Updated', render: (t) => when(t.updatedAt) },
                { key: 'actions', label: 'Next step', render: (t) => (
                  <div className="flex flex-wrap gap-1.5">
                    {actionsFor(t).map((step) => <Button key={step.action} variant="ghost" disabled={busy} onClick={() => run(t, step)}>{step.label || words(step.action)}</Button>)}
                    {!actionsFor(t).length && <span className="text-gray-400">—</span>}
                  </div>) }
              ]} />
            )}
        <Pager page={page} pages={list.raw?.pagination?.pages} onPage={setPage} />
      </Card>
    </>
  );
};

/* ---------- Configuration ---------- */

const ItemEditor = ({ item, open, onToggle, onChange, onRemove }) => {
  const editable = Object.keys(item).filter((k) => k !== '_id' && k !== 'meta' && typeof item[k] !== 'object');
  const title = item.label || item.title || item.name || (item.role && words(item.role)) || (item.level !== undefined && `Level ${item.level}`) || item.code || 'Item';
  const hint = item.from ? `${words(item.from)} → ${words(item.to)}` : item.code || item.key || '';
  return (
    <div className="border border-gray-200 rounded-lg">
      <div className="flex items-center gap-2 px-3">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-2 py-2.5 text-left">
          <FiChevronDown className={`shrink-0 text-gray-400 transition-transform ${open ? '' : '-rotate-90'}`} />
          {item.color && <span className="shrink-0 w-3 h-3 rounded-full" style={{ background: item.color }} />}
          <span className="text-sm font-semibold text-gray-800 truncate">{title}</span>
          <span className="text-xs text-gray-400 truncate">{hint}</span>
          {item.isActive === false && <Badge>off</Badge>}
        </button>
        <button type="button" onClick={onRemove} aria-label={`Remove ${title}`} className="p-2 text-red-600 rounded hover:bg-red-50"><FiTrash2 /></button>
      </div>
      {open && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3 border-t border-gray-100">
          {editable.map((k) => (typeof item[k] === 'boolean' ? (
            <label key={k} className="flex items-center gap-2 text-sm text-gray-700 self-end h-9">
              <input type="checkbox" checked={item[k]} onChange={(e) => onChange({ [k]: e.target.checked })} /> {words(k)}
            </label>
          ) : (
            <Field key={k} label={words(k)}>
              <input type={typeof item[k] === 'number' ? 'number' : 'text'} className={inputCls} value={item[k] ?? ''}
                onChange={(e) => onChange({ [k]: typeof item[k] === 'number' ? Number(e.target.value) : e.target.value })} />
            </Field>
          )))}
        </div>
      )}
    </div>
  );
};

const Configuration = ({ config, setConfig, dirty, saving, onSave }) => {
  const [section, setSection] = useState('categories');
  const [openIndex, setOpenIndex] = useState(null);
  const list = config[section] || [];
  const name = SECTION_KEYS.find((s) => s[0] === section)?.[1];
  const update = (next) => setConfig((c) => ({ ...c, [section]: next(c[section] || []) }));

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-[200px_1fr] gap-4 items-start">
        <Card>
          <div className="-m-2 flex md:flex-col flex-wrap gap-0.5">
            {SECTION_KEYS.map(([key, label]) => (
              <button key={key} type="button" onClick={() => { setSection(key); setOpenIndex(null); }}
                className={`flex justify-between gap-2 px-3 py-2 rounded-lg text-xs font-bold text-left ${section === key ? 'bg-teal-50 text-teal-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                {label}<span className="text-gray-400">{config[key]?.length || 0}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card title={name} right={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => { update((l) => [...l, emptyItem(section)]); setOpenIndex(list.length); }}><FiPlus /> Add</Button>
            <Button onClick={onSave} disabled={saving || !dirty}><FiSave /> {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</Button>
          </div>}>
          <div className="space-y-2">
            {list.map((item, index) => (
              <ItemEditor key={index} item={item} open={openIndex === index}
                onToggle={() => setOpenIndex(openIndex === index ? null : index)}
                onChange={(patch) => update((l) => l.map((x, i) => (i === index ? { ...x, ...patch } : x)))}
                onRemove={() => { update((l) => l.filter((_, i) => i !== index)); setOpenIndex(null); }} />
            ))}
            {!list.length && <Empty>Nothing here yet. Click Add.</Empty>}
          </div>
        </Card>
      </div>

      <Card title="General" right={<Button onClick={onSave} disabled={saving || !dirty}><FiSave /> {dirty ? 'Save changes' : 'Saved'}</Button>}>
        <div className="grid md:grid-cols-3 gap-3">
          <Field label="Ticket number prefix">
            <input className={inputCls} value={config.ticketNumber?.prefix || ''}
              onChange={(e) => setConfig((c) => ({ ...c, ticketNumber: { ...c.ticketNumber, prefix: e.target.value } }))} />
          </Field>
          <Field label="Max attachments">
            <input type="number" className={inputCls} value={config.attachmentRules?.maxFiles || 5}
              onChange={(e) => setConfig((c) => ({ ...c, attachmentRules: { ...c.attachmentRules, maxFiles: Number(e.target.value) } }))} />
          </Field>
          <Field label="Dashboard status codes (comma separated)">
            {/* uncontrolled, so a comma can be typed */}
            <input className={inputCls} defaultValue={(config.dashboardStatStatusCodes || []).join(', ')}
              onChange={(e) => { const codes = e.target.value.split(',').map((s) => s.trim()).filter(Boolean); setConfig((c) => ({ ...c, dashboardStatStatusCodes: codes })); }} />
          </Field>
        </div>
      </Card>
    </div>
  );
};

/* ---------- Analytics ---------- */

const Breakdown = ({ title, rows = [] }) => {
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  const max = sorted[0]?.count || 1;
  return (
    <Card title={title}>
      {!sorted.length ? <Empty /> : sorted.map((r) => (
        <div key={r._id} className="py-1.5">
          <div className="flex justify-between text-sm"><span>{words(r._id)}</span><b>{r.count}</b></div>
          <div className="h-1.5 mt-1 rounded-full bg-gray-100"><div className="h-full rounded-full bg-[#10AFA5]" style={{ width: `${(r.count / max) * 100}%` }} /></div>
        </div>
      ))}
    </Card>
  );
};

const Analytics = () => {
  const data = useApi('/admin/vendor-support/analytics');
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  if (!data.data) return <Loading />;
  const { sla = {}, byStatus, byPriority, byCategory } = data.data;
  return (
    <>
      <div className="grid sm:grid-cols-3 gap-4">
        {[['Total tickets', sla.total || 0], ['SLA breached', sla.breached || 0, sla.breached > 0], ['Average first response (min)', Math.round(sla.avgResponse || 0)]].map(([label, value, bad]) => (
          <Card key={label}><div className="text-[10px] font-bold uppercase text-gray-400">{label}</div><div className={`text-2xl font-extrabold ${bad ? 'text-red-600' : ''}`}>{value}</div></Card>
        ))}
      </div>
      <div className="grid md:grid-cols-3 gap-4 items-start">
        <Breakdown title="By status" rows={byStatus} />
        <Breakdown title="By priority" rows={byPriority} />
        <Breakdown title="By category" rows={byCategory} />
      </div>
    </>
  );
};

/* ---------- Page ---------- */

const TABS = [['tickets', 'Tickets'], ['config', 'Configuration'], ['analytics', 'Analytics']];

const VendorSupportAdmin = () => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'tickets';
  // Held here so unsaved edits survive switching tabs
  const [config, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    setError(null);
    adminVendorSupportService.getConfig()
      .then((res) => { if (res.success) setDraft(res.data); })
      .catch((e) => setError(errMsg(e)));
  }, []);
  useEffect(load, [load]);

  const setConfig = (next) => { setDraft(next); setDirty(true); };
  const save = async () => {
    setSaving(true);
    try {
      const res = await adminVendorSupportService.saveConfig(config);
      if (res.success) {
        setDraft(res.data);
        setDirty(false);
        toast.success('Support configuration saved');
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page>
      <Tabs items={TABS} value={tab} onChange={(k) => setParams(k === 'tickets' ? {} : { tab: k }, { replace: true })} />
      {error ? <ErrorBox error={error} onRetry={load} />
        : !config ? <Loading />
          : tab === 'tickets' ? <Tickets workflow={config.workflow || []} />
            : tab === 'config' ? <Configuration config={config} setConfig={setConfig} dirty={dirty} saving={saving} onSave={save} />
              : <Analytics />}
    </Page>
  );
};

export default VendorSupportAdmin;
