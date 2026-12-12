import React, { useState } from 'react';
import { Button, Loading, ErrorBox, Table, Empty, Pager } from '../ControlCenter/ui';
import { useApi, inr, when } from '../ControlCenter/helpers';
import { hasAdminPermission } from '../../utils/adminPermissions';
import WalletModal from './WalletModal';

/** Wallet tab on a person's page: balances, the change dialog and the history. */
const WalletPanel = ({ type, id }) => {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const wallet = useApi(`/admin/wallets/${type}/${id}`, { page });
  if (wallet.error) return <ErrorBox error={wallet.error} onRetry={wallet.reload} />;
  if (!wallet.data) return <Loading />;
  const history = wallet.data.history || [];
  const { pages, total } = wallet.data.pagination || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-8">
        <div>
          <div className="text-xs font-bold uppercase text-gray-400">{type === 'vendor' ? 'Earnings' : 'Balance'}</div>
          <div className="text-2xl font-extrabold">{inr(wallet.data.balance)}</div>
        </div>
        {type === 'vendor' && (
          <div>
            <div className="text-xs font-bold uppercase text-gray-400">Dues owed to you</div>
            <div className="text-2xl font-extrabold">{inr(wallet.data.dues)}</div>
          </div>
        )}
        {hasAdminPermission('wallet.manage') && <Button onClick={() => setOpen(true)}>Manage wallet</Button>}
      </div>

      <div>
        <h3 className="text-sm font-bold text-gray-800 mb-2">Wallet history {total > 0 && <span className="font-normal text-gray-400">({total})</span>}</h3>
        {!history.length ? <Empty>No transactions yet.</Empty> : (
          <Table
            rows={history}
            columns={[
              { key: 'at', label: 'When', render: (r) => when(r.at) },
              { key: 'type', label: 'Type', render: (r) => <span className="capitalize">{String(r.type).replace(/_/g, ' ')}</span> },
              { key: 'amount', label: 'Amount', render: (r) => inr(r.amount) },
              { key: 'note', label: 'Note', render: (r) => r.note || '—' }
            ]}
          />
        )}
        <Pager page={page} pages={pages} onPage={setPage} />
      </div>

      {open && <WalletModal type={type} id={id} onClose={() => setOpen(false)} onChanged={() => { setPage(1); wallet.reload(); }} />}
    </div>
  );
};

export default WalletPanel;
