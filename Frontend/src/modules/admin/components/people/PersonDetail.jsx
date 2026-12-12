import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { Card, Button, Table, Loading, ErrorBox, Empty, Badge, Pager } from '../../pages/ControlCenter/ui';
import { useApi, errMsg, inr, when, statusTone } from '../../pages/ControlCenter/helpers';
import WalletModal from '../../pages/Wallets/WalletModal';

/**
 * Page shell shared by the worker and engineer detail pages: header actions,
 * tabs, and the Jobs and Wallet tabs.
 */

const JobsTab = ({ kind, id }) => {
  const [page, setPage] = useState(1);
  const list = useApi(`/admin/${kind}/${id}/jobs`, { page, limit: 20 });
  if (list.error) return <ErrorBox error={list.error} onRetry={list.reload} />;
  if (!list.data) return <Loading />;
  if (!list.data.length) return <Empty>No jobs yet.</Empty>;
  return (
    <div className="space-y-3">
      <Table
        rows={list.data}
        columns={[
          {
            key: 'booking', label: 'Job', render: (j) => (j.jobSource === 'vendor_ops'
              ? <span className="font-semibold">{j.jobCode || j._id.slice(-6)} <span className="text-xs text-gray-400">vendor job</span></span>
              : <Link className="text-blue-600 font-semibold hover:underline" to={`/admin/bookings/${j._id}`}>{j.bookingNumber || j._id.slice(-6)}</Link>)
          },
          { key: 'service', label: 'Service', render: (j) => j.serviceId?.title || j.serviceName || j.title || '—' },
          { key: 'customer', label: 'Customer', render: (j) => j.userId?.name || j.clientName || '—' },
          { key: 'status', label: 'Status', render: (j) => <Badge tone={statusTone(j.status)}>{String(j.status || '—').replace(/_/g, ' ')}</Badge> },
          { key: 'amount', label: 'Amount', render: (j) => inr(j.finalAmount ?? j.budget) },
          { key: 'createdAt', label: 'Created', render: (j) => when(j.createdAt) },
        ]}
      />
      <Pager page={page} pages={list.raw?.pagination?.pages} onPage={setPage} />
    </div>
  );
};

const WalletTab = ({ type, id }) => {
  const [open, setOpen] = useState(false);
  const wallet = useApi(`/admin/wallets/${type}/${id}`);
  if (wallet.error) return <ErrorBox error={wallet.error} onRetry={wallet.reload} />;
  if (!wallet.data) return <Loading />;
  return (
    <div className="flex flex-wrap items-end gap-8">
      <div>
        <div className="text-xs font-bold uppercase text-gray-400">Balance</div>
        <div className="text-2xl font-extrabold">{inr(wallet.data.balance)}</div>
      </div>
      <Button onClick={() => setOpen(true)}>{hasAdminPermission('wallet.manage') ? 'Manage wallet' : 'View history'}</Button>
      {open && <WalletModal type={type} id={id} onClose={() => setOpen(false)} onChanged={wallet.reload} />}
    </div>
  );
};

const PersonDetail = ({ kind, id, person, error, reload, service, renderProfile, renderDocuments }) => {
  const noun = kind === 'engineers' ? 'engineer' : 'worker';
  const Noun = noun.charAt(0).toUpperCase() + noun.slice(1);
  const listPath = `/admin/${kind}/all`;
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);

  const back = (
    <Button variant="ghost" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(listPath))}>
      <FiArrowLeft /> Back
    </Button>
  );

  if (error) return <div className="space-y-4">{back}<ErrorBox error={error} onRetry={reload} /></div>;
  if (!person) return <Loading />;

  const tabs = [['profile', 'Profile'], ['documents', 'Documents'], ['jobs', 'Jobs']];
  if (hasAdminPermission('wallet.read')) tabs.push(['wallet', 'Wallet']);
  const tab = tabs.some(([key]) => key === params.get('tab')) ? params.get('tab') : 'profile';

  const run = async (call, done) => {
    setBusy(true);
    try {
      const response = await call();
      if (response && response.success === false) throw new Error(response.message);
      toast.success(response?.message || done);
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => { if (await run(() => service.approve(id), `${Noun} approved`)) reload(); };
  const reject = async () => {
    if (!window.confirm(`Reject this ${noun} registration?`)) return;
    if (await run(() => service.reject(id), `${Noun} rejected`)) reload();
  };
  const toggleLogin = async () => {
    if (await run(() => service.toggle(id, !person.isActive), person.isActive ? 'Login disabled' : 'Login enabled')) reload();
  };
  const remove = async () => {
    if (!window.confirm(`Are you sure you want to delete this ${noun}? This action cannot be undone.`)) return;
    if (await run(() => service.remove(id), `${Noun} deleted`)) navigate(listPath, { replace: true });
  };

  const photo = person.selfieUrl || person.profilePhoto;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {back}
          {photo
            ? <img src={photo} alt="" className="w-10 h-10 rounded-full object-cover border border-gray-200" />
            : <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold">{(person.name || '?').charAt(0).toUpperCase()}</div>}
          <h2 className="text-lg font-extrabold text-gray-900">{person.name || Noun}</h2>
          <Badge tone={statusTone(person.approvalStatus)}>{person.approvalStatus || 'pending'}</Badge>
          {!person.isActive && <Badge tone="red">login disabled</Badge>}
        </div>
        <div className="flex flex-wrap gap-2">
          {person.approvalStatus === 'pending' && (<>
            <Button onClick={approve} disabled={busy}>Approve {noun}</Button>
            <Button variant="danger" onClick={reject} disabled={busy}>Reject {noun}</Button>
          </>)}
          <Button variant="ghost" onClick={toggleLogin} disabled={busy}>{person.isActive ? 'Disable login' : 'Enable login'}</Button>
          <Button variant="danger" onClick={remove} disabled={busy}>Delete</Button>
        </div>
      </div>

      <div className="flex gap-2 border-b border-gray-200 pb-2">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setParams(key === 'profile' ? {} : { tab: key }, { replace: true })}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${tab === key ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {label}
          </button>
        ))}
      </div>

      <Card>
        {tab === 'profile' && renderProfile()}
        {tab === 'documents' && renderDocuments()}
        {tab === 'jobs' && <JobsTab kind={kind} id={id} />}
        {tab === 'wallet' && <WalletTab type={noun} id={id} />}
      </Card>
    </div>
  );
};

export default PersonDetail;
