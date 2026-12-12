import React, { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import api from '../../../../services/api';
import { adminUserService } from '../../../../services/adminUserService';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { Card, Button, Table, Loading, ErrorBox, Empty, Badge, Field, Pager } from '../ControlCenter/ui';
import { useApi, act, errMsg, inr, when, statusTone, inputCls } from '../ControlCenter/helpers';
import WalletPanel from '../Wallets/WalletPanel';

const TABS = [['profile', 'Profile'], ['bookings', 'Bookings'], ['wallet', 'Wallet'], ['addresses', 'Addresses'], ['refunds', 'Refunds'], ['activity', 'Activity']];
const label = (value) => String(value || '—').replace(/_/g, ' ');

const Profile = ({ id, user, stats, onSaved }) => {
  const [form, setForm] = useState(null);
  const f = form || { name: user.name || '', email: user.email || '' };
  const save = async () => {
    if (await act(() => api.put(`/admin/users/${id}`, form), 'Saved')) {
      setForm(null);
      onSaved();
    }
  };
  return (
    <div className="space-y-4 text-sm">
      <div className="grid sm:grid-cols-3 gap-3">
        {[['Bookings', stats?.totalBookings ?? 0], ['Completed', stats?.completedBookings ?? 0], ['Spent', inr(stats?.totalSpent)]].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-gray-100 bg-gray-50 p-3">
            <div className="text-[10px] font-bold uppercase text-gray-400">{k}</div>
            <div className="text-lg font-bold text-gray-900">{v}</div>
          </div>
        ))}
      </div>
      <p className="text-gray-500">Phone {user.phone ? <a href={`tel:${user.phone}`} className="text-gray-900 hover:underline">{user.phone}</a> : '—'} · Joined {when(user.createdAt)}</p>
      <div className="grid sm:grid-cols-2 gap-3 max-w-2xl">
        <Field label="Name"><input value={f.name} onChange={(e) => setForm({ ...f, name: e.target.value })} className={inputCls} /></Field>
        <Field label="Email"><input value={f.email} onChange={(e) => setForm({ ...f, email: e.target.value })} className={inputCls} /></Field>
      </div>
      <Button disabled={!form} onClick={save}>Save changes</Button>
    </div>
  );
};

const Bookings = ({ id }) => {
  const [page, setPage] = useState(1);
  const list = useApi(`/admin/users/${id}/bookings`, { page, limit: 20 });
  if (list.error) return <ErrorBox error={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty>No bookings yet.</Empty>;
  return (
    <div>
      <Table
        rows={list.data}
        columns={[
          { key: 'bookingNumber', label: 'Booking', render: (b) => <Link to={`/admin/bookings/${b._id}`} className="text-blue-600 font-semibold hover:underline">{b.bookingNumber || b._id.slice(-6)}</Link> },
          { key: 'service', label: 'Service', render: (b) => b.serviceId?.title || b.serviceName || '—' },
          { key: 'status', label: 'Status', render: (b) => <Badge tone={statusTone(b.status)}>{label(b.status)}</Badge> },
          { key: 'finalAmount', label: 'Amount', render: (b) => inr(b.finalAmount) },
          { key: 'paymentStatus', label: 'Payment', render: (b) => label(b.paymentStatus) },
          { key: 'createdAt', label: 'Booked', render: (b) => when(b.createdAt) }
        ]}
      />
      <Pager page={page} pages={list.raw?.pagination?.pages} onPage={setPage} />
    </div>
  );
};

/** Tabs that are just a table of what the API returns */
const LISTS = {
  addresses: {
    empty: 'No saved addresses.',
    columns: [
      { key: 'label', label: 'Label', render: (r) => <span>{r.label || r.type}{r.isDefault && <> <Badge tone="teal">default</Badge></>}</span> },
      { key: 'fullAddress', label: 'Address', render: (r) => r.fullAddress || r.addressLine1 },
      { key: 'city', label: 'City' },
      { key: 'pincode', label: 'Pincode' }
    ]
  },
  refunds: {
    empty: 'No refunds.',
    columns: [
      { key: 'amount', label: 'Amount', render: (r) => inr(r.amount) },
      { key: 'paymentMethod', label: 'Method' },
      { key: 'status', label: 'Status' },
      { key: 'description', label: 'Reason' },
      { key: 'createdAt', label: 'Date', render: (r) => when(r.createdAt) }
    ]
  },
  activity: {
    empty: 'No activity.',
    columns: [
      { key: 'at', label: 'When', render: (r) => when(r.at) },
      { key: 'kind', label: 'Type', render: (r) => <Badge>{r.kind}</Badge> },
      { key: 'text', label: 'Event' }
    ]
  }
};

const ListTab = ({ id, name }) => {
  const list = useApi(`/admin/users/${id}/${name}`);
  if (list.error) return <ErrorBox error={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty>{LISTS[name].empty}</Empty>;
  return <Table rows={list.data} rowKey={(r) => r._id || r.at || JSON.stringify(r).slice(0, 60)} columns={LISTS[name].columns} />;
};

/** Everything about one customer: /admin/users/:userId */
const CustomerDetail = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const details = useApi(`/admin/users/${userId}`);
  const [busy, setBusy] = useState(false);
  const user = details.data?.user;

  const back = (
    <Button variant="ghost" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/admin/users/all'))}>
      <FiArrowLeft /> Back
    </Button>
  );

  if (details.error) return <div className="space-y-4">{back}<ErrorBox error={details.error} onRetry={details.reload} /></div>;
  if (!user) return <Loading />;

  const tabs = TABS.filter(([key]) => key !== 'wallet' || hasAdminPermission('wallet.read'));
  const tab = tabs.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'profile';

  const run = async (call, after) => {
    setBusy(true);
    try {
      const response = await call();
      toast.success(response?.message || 'Done');
      after();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = () => {
    // The reason is stored in the audit log with the old/new status
    const reason = window.prompt(`Reason to ${user.isActive ? 'block' : 'activate'} this user:`);
    if (reason) run(() => adminUserService.toggleUserStatus(userId, !user.isActive, reason), details.reload);
  };
  const remove = () => {
    if (!window.confirm('Are you sure you want to delete this user? This action cannot be undone.')) return;
    run(() => adminUserService.deleteUser(userId), () => navigate('/admin/users/all', { replace: true }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {back}
          <h2 className="text-lg font-extrabold text-gray-900">{user.name || 'Customer'}</h2>
          <Badge tone={user.isActive ? 'green' : 'red'}>{user.isActive ? 'active' : 'blocked'}</Badge>
          {user.googleId && <Badge tone="blue">Google</Badge>}
          {user.appleId && <Badge tone="gray">Apple</Badge>}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={toggleStatus} disabled={busy}>{user.isActive ? 'Block user' : 'Activate user'}</Button>
          <Button variant="danger" onClick={remove} disabled={busy}>Delete</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        {tabs.map(([key, name]) => (
          <button key={key} type="button" onClick={() => setParams(key === 'profile' ? {} : { tab: key }, { replace: true })}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${tab === key ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {name}
          </button>
        ))}
      </div>

      <Card>
        {tab === 'profile' && <Profile id={userId} user={user} stats={details.data.stats} onSaved={details.reload} />}
        {tab === 'bookings' && <Bookings id={userId} />}
        {tab === 'wallet' && <WalletPanel key={userId} type="customer" id={userId} />}
        {LISTS[tab] && <ListTab key={tab} id={userId} name={tab} />}
      </Card>
    </div>
  );
};

export default CustomerDetail;
