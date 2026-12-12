import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDebounce } from 'use-debounce';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { Card, Button, Table, Loading, ErrorBox, Empty, Pager } from '../ControlCenter/ui';
import { useApi, inr, inputCls } from '../ControlCenter/helpers';
import WalletModal from './WalletModal';

const TYPES = [
  ['worker', 'Workers'],
  ['engineer', 'Engineers'],
  ['vendor', 'Vendors'],
  ['customer', 'Customers'],
  ['b2b', 'B2B Companies'],
];

const WalletList = ({ type, onOpen, version }) => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [query] = useDebounce(search, 300);
  const list = useApi('/admin/wallets', { type, search: query, page, version });
  const rows = list.data?.rows || [];

  const columns = [
    { key: 'name', label: 'Name' },
    { key: 'phone', label: 'Phone' },
    { key: 'balance', label: type === 'vendor' ? 'Earnings' : 'Balance', render: (r) => inr(r.balance) },
    ...(type === 'vendor' ? [{ key: 'dues', label: 'Dues', render: (r) => inr(r.dues) }] : []),
    ...(type === 'b2b' ? [{ key: 'reserved', label: 'Reserved', render: (r) => inr(r.reserved) }] : []),
    {
      key: 'open',
      label: '',
      render: (r) => (
        <Button variant="ghost" onClick={() => onOpen(r.id)}>
          {hasAdminPermission('wallet.manage') ? 'Manage' : 'View'}
        </Button>
      ),
    },
  ];

  return (
    <Card>
      <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        placeholder="Search by name, phone or email" className={`${inputCls} max-w-sm mb-3`} />
      {list.error ? <ErrorBox error={list.error} onRetry={list.reload} />
        : !list.data ? <Loading />
          : rows.length === 0 ? <Empty>No one matches.</Empty>
            : <Table rows={rows} columns={columns} />}
      <Pager page={page} pages={list.data?.pagination?.pages || 1} onPage={setPage} />
    </Card>
  );
};

const Wallets = () => {
  const [params, setParams] = useSearchParams();
  const type = TYPES.some(([key]) => key === params.get('type')) ? params.get('type') : 'worker';
  const id = params.get('id');
  const [version, setVersion] = useState(0); // bumps after a change so the list refetches

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TYPES.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setParams({ type: key })}
            className={`px-3 py-2 rounded-lg text-sm font-semibold cursor-pointer ${key === type ? 'bg-primary-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
            {label}
          </button>
        ))}
      </div>

      <WalletList key={type} type={type} version={version} onOpen={(rowId) => setParams({ type, id: rowId })} />

      {id && (
        <WalletModal key={`${type}-${id}`} type={type} id={id}
          onClose={() => setParams({ type })} onChanged={() => setVersion((v) => v + 1)} />
      )}
    </div>
  );
};

export default Wallets;
