import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { FiSearch } from 'react-icons/fi';
import { useDebounce } from 'use-debounce';
import { formatDate, formatSlot } from '../../utils/bookingFormat';
import { Card, Table, Loading, ErrorBox, Empty, Badge, Pager } from '../ControlCenter/ui';
import { useApi, inr, statusTone, inputCls } from '../ControlCenter/helpers';
import Select from '../../components/common/Select';

// The API groups the detailed statuses under these (BOOKING_STATUS_GROUPS)
const STATUS_FILTERS = [
  ['', 'All statuses'],
  ['pending', 'Pending'],
  ['confirmed', 'Confirmed'],
  ['in_progress', 'In progress'],
  ['completed', 'Completed'],
  ['cancelled', 'Cancelled']
];

const statusLabel = (status) => {
  const text = String(status || '—').replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const assignee = (b) => b.workerId?.name || b.engineerId?.name || b.vendorId?.businessName || b.vendorId?.name;

const UserBookings = () => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(params.get('q') || '');
  const [query] = useDebounce(search.trim(), 400);

  // Filters live in the URL, so Back returns to the same list
  const setFilters = (changes) => {
    const next = { q: params.get('q') || '', status, page: '', ...changes };
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v)), { replace: true });
  };

  useEffect(() => {
    if (query !== (params.get('q') || '')) setFilters({ q: query });
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useApi('/admin/users/bookings', {
    page,
    limit: 20,
    status: status || undefined,
    search: params.get('q') || undefined
  });

  const columns = [
    {
      key: 'booking', label: 'Booking no.',
      render: (b) => (
        <Link to={`/admin/bookings/${b._id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-blue-600 hover:underline whitespace-nowrap">
          #{b.bookingNumber || b._id.slice(-6).toUpperCase()}
        </Link>
      )
    },
    { key: 'service', label: 'Service', render: (b) => b.serviceId?.title || b.serviceName || 'General Service' },
    { key: 'customer', label: 'Customer', render: (b) => b.userId?.name || '—' },
    { key: 'assigned', label: 'Assigned to', render: (b) => assignee(b) || <span className="text-gray-400">Not assigned</span> },
    {
      key: 'scheduled', label: 'Scheduled',
      render: (b) => (
        <div className="whitespace-nowrap">
          <div>{formatDate(b.scheduledDate)}</div>
          <div className="text-xs text-gray-400">{formatSlot(b)}</div>
        </div>
      )
    },
    { key: 'status', label: 'Status', render: (b) => <span className="whitespace-nowrap"><Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge></span> },
    { key: 'amount', label: 'Amount', render: (b) => <span className="font-semibold whitespace-nowrap">{inr(b.finalAmount)}</span> }
  ];

  return (
    <Card>
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div className="flex-1 relative">
          <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by customer name, phone or email" className={`${inputCls} pl-9`} />
        </div>
        <Select value={status} onChange={(e) => setFilters({ status: e.target.value })} className={`${inputCls} sm:w-48`}>
          {STATUS_FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>

      {list.error ? <ErrorBox error={list.error} onRetry={list.reload} />
        : !list.data ? <Loading />
          : !list.data.length ? <Empty>No bookings found.</Empty>
            : (
              <>
                <Table columns={columns} rows={list.data} onRowClick={(b) => navigate(`/admin/bookings/${b._id}`)} />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="pt-3 text-xs text-gray-500">{list.raw?.pagination?.total} bookings</span>
                  <Pager page={page} pages={list.raw?.pagination?.pages} onPage={(p) => setFilters({ page: p > 1 ? String(p) : '' })} />
                </div>
              </>
            )}
    </Card>
  );
};

export default UserBookings;
