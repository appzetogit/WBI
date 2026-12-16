import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiEye, FiSearch } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { Page, Card, Table, Badge, Loading, Empty, Button, Tabs, Pager } from '../../pages/ControlCenter/ui';
import { inputCls } from '../../pages/ControlCenter/helpers';
import Select from '../common/Select';

const PAGE_SIZE = 20;
const TONES = { approved: 'green', pending: 'amber', rejected: 'red', suspended: 'red' };
const STATUSES = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['suspended', 'Suspended'], ['rejected', 'Rejected']];

/**
 * The workers and engineers lists.
 * api: { list, approve, reject, toggle, remove }
 * filters: extra dropdowns as { key, options: [[value, label]], match(row, value) }
 */
const PeopleList = ({ noun, path, api, toRow, filters = [] }) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters and page live in the URL, so Back returns to the same list
  const status = params.get('status') || 'all';
  const search = params.get('q') || '';
  const setParam = (changes) => setParams((current) => {
    const next = new URLSearchParams(current);
    Object.entries({ page: '1', ...changes }).forEach(([key, value]) => {
      if (!value || value === 'all' || (key === 'page' && value === '1')) next.delete(key);
      else next.set(key, value);
    });
    return next;
  }, { replace: true });

  const Noun = noun[0].toUpperCase() + noun.slice(1);

  const load = useCallback(async () => {
    try {
      // Filtering happens in the browser. Without a limit the API returns only 20.
      const response = await api.list({ limit: 500 });
      if (!response.success) throw new Error(response.message);
      const total = response.pagination?.total || 0;
      if (total > response.data.length) toast(`Showing the newest ${response.data.length} of ${total} ${noun}s.`);
      setPeople(response.data.map(toRow));
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to load ${noun}s`);
    } finally {
      setLoading(false);
    }
  }, [api, toRow, noun]);

  useEffect(() => {
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const run = async (request, done, apply) => {
    try {
      const response = await request();
      if (!response.success) throw new Error(response.message);
      setPeople(apply);
      toast.success(done);
    } catch (error) {
      toast.error(error.response?.data?.message || error.message || `Could not update the ${noun}`);
    }
  };
  const patch = (id, changes) => (list) => list.map((p) => (p.id === id ? { ...p, ...changes } : p));

  const approve = (p) => run(() => api.approve(p.id), `${Noun} approved`, patch(p.id, { approvalStatus: 'approved' }));
  const reject = (p) => window.confirm(`Reject ${p.name}?`)
    && run(() => api.reject(p.id), `${Noun} rejected`, patch(p.id, { approvalStatus: 'rejected' }));
  const toggle = (p) => run(() => api.toggle(p.id, !p.isActive), `Login ${p.isActive ? 'disabled' : 'enabled'}`, patch(p.id, { isActive: !p.isActive }));
  const remove = (p) => window.confirm(`Delete ${p.name}? This cannot be undone.`)
    && run(() => api.remove(p.id), `${Noun} deleted`, (list) => list.filter((x) => x.id !== p.id));

  const q = search.toLowerCase();
  const matched = people.filter((p) =>
    filters.every((f) => (params.get(f.key) || 'all') === 'all' || f.match(p, params.get(f.key)))
    && [p.name, p.email, p.phone, p.serviceCategory].some((v) => String(v || '').toLowerCase().includes(q)));
  const shown = matched.filter((p) => status === 'all' || p.approvalStatus === status);
  const count = (key) => (key === 'all' ? matched.length : matched.filter((p) => p.approvalStatus === key).length);
  const pages = Math.ceil(shown.length / PAGE_SIZE);
  const page = Math.min(Number(params.get('page')) || 1, Math.max(pages, 1));
  const rows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const columns = [
    { key: 'name', label: Noun, render: (p) => <><div className="font-bold text-gray-900">{p.name}</div><div className="text-xs text-gray-500">{p.phone || p.email}</div>{p.phone && <div className="text-xs text-gray-400">{p.email}</div>}</> },
    { key: 'serviceCategory', label: 'Service', render: (p) => p.serviceCategory || '—' },
    { key: 'status', label: 'Status', render: (p) => (
      <div className="flex flex-wrap gap-1">
        <Badge tone={TONES[p.approvalStatus] || 'gray'} className="capitalize">{p.approvalStatus}</Badge>
        {!p.isActive && <Badge tone="gray">login off</Badge>}
      </div>) },
    { key: 'actions', label: 'Actions', align: 'right', render: (p) => (
      // Buttons must not also open the profile
      <div className="flex flex-wrap justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
        <Button variant="ghost" onClick={() => navigate(`${path}/${p.id}`)}>
          <FiEye className="w-3.5 h-3.5" />
          View Details
        </Button>
        {p.approvalStatus === 'pending' && <>
          <Button onClick={() => approve(p)}>Approve</Button>
          <Button variant="ghost" onClick={() => reject(p)}>Reject</Button>
        </>}
        <Button variant="ghost" onClick={() => toggle(p)}>{p.isActive ? 'Disable login' : 'Enable login'}</Button>
        <Button variant="ghost" className="!text-red-600" onClick={() => remove(p)}>Delete</Button>
      </div>) }
  ];

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs items={STATUSES.map(([key, label]) => [key, label, loading ? undefined : count(key)])} value={status}
          onChange={(key) => setParam({ status: key })} />
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {filters.map((f) => (
            <Select key={f.key} value={params.get(f.key) || 'all'} onChange={(e) => setParam({ [f.key]: e.target.value })} className="w-auto h-9 border border-gray-200 rounded-lg px-3 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-200">
              {f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          ))}
          <div className="relative w-full sm:w-64">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => setParam({ q: e.target.value })} placeholder="Search name, phone, service…" className={`${inputCls} !pl-9`} />
          </div>
        </div>
      </div>
      <Card>
        {loading ? <Loading /> : !rows.length ? <Empty>No {noun}s found.</Empty>
          : <Table rows={rows} rowKey={(p) => p.id} columns={columns} onRowClick={(p) => navigate(`${path}/${p.id}`)} />}
        <Pager page={page} pages={pages} onPage={(next) => setParam({ page: String(next) })} />
      </Card>
    </Page>
  );
};

export default PeopleList;
