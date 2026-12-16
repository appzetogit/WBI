import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { formatDate, formatSlot } from '../../utils/bookingFormat';
import { Card, Button, Table, Loading, ErrorBox, Empty, Badge } from '../ControlCenter/ui';
import { useApi, inr, when, statusTone } from '../ControlCenter/helpers';
import BookingActions from './BookingActions';

// [tab, label, permission]. Each tab is /admin/bookings/:id/<tab>
const TABS = [
  ['overview', 'Overview'],
  ['assign', 'Assign provider', 'jobs.assign'],
  ['reassign', 'Reassign worker', 'jobs.assign'],
  ['status', 'Update status', 'jobs.assign'],
  ['track', 'Track matching', 'jobs.read'],
  ['refund', 'Refund / hold', 'payments.refund'],
  ['note', 'Add note', 'jobs.assign'],
];

const CLOSED = ['completed', 'closed', 'cancelled', 'rejected', 'refunded'];

/** Whether an action makes sense for this booking as it stands */
const isAvailable = (key, booking) => {
  const closed = CLOSED.includes(String(booking.status).toLowerCase());
  const hasAssignee = Boolean(booking.workerId || booking.engineerId || booking.vendorId);
  if (key === 'assign') return !closed && !hasAssignee;
  if (key === 'reassign') return !closed && hasAssignee;
  if (key === 'cancel') return !closed;
  return true;
};

const text = (value) => (value ? String(value).replace(/_/g, ' ') : '—');

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm">
    <span className="text-gray-500">{label}</span>
    <span className="font-medium text-gray-900 text-right break-words">{children || '—'}</span>
  </div>
);

const Person = ({ person, to, empty }) => (person ? (
  <>
    <Row label="Name">
      {to ? <Link to={to} className="text-blue-600 hover:underline">{person.businessName || person.name}</Link> : person.businessName || person.name}
    </Row>
    <Row label="Phone">
      {person.phone && (<>
        <a href={`tel:${person.phone}`} className="hover:underline">{person.phone}</a>
        <a href={`https://wa.me/${person.phone}`} target="_blank" rel="noreferrer" className="ml-2 text-green-600 hover:underline">WhatsApp</a>
      </>)}
    </Row>
    {person.email && <Row label="Email">{person.email}</Row>}
    {person.rating ? <Row label="Rating">★ {person.rating}</Row> : null}
  </>
) : <Empty>{empty}</Empty>);

const BookingDetail = () => {
  const { bookingId, view } = useParams();
  const navigate = useNavigate();
  const [cancelling, setCancelling] = useState(false);
  const details = useApi(`/admin/bookings/${bookingId}`);
  const logs = useApi(`/admin/bookings/${bookingId}/logs`);
  const booking = details.data;

  const back = (
    <Button variant="ghost" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/admin/bookings'))}>
      <FiArrowLeft /> Back
    </Button>
  );

  if (details.error) return <div className="space-y-4">{back}<ErrorBox error={details.error} onRetry={details.reload} /></div>;
  // The id check stops the previous booking showing while the next one loads
  if (!booking || booking._id !== bookingId) return <Loading />;

  const reload = () => { details.reload(); logs.reload(); };
  const address = booking.address || {};
  const bookingPath = `/admin/bookings/${bookingId}`;
  const can = (key, perm) => hasAdminPermission(perm) && isAvailable(key, booking);
  const tabs = TABS.filter(([key, , perm]) => can(key, perm));
  const current = view || 'overview';
  const allowed = tabs.some(([key]) => key === current);
  // Replace, so Back leaves the booking instead of stepping through its tabs
  const open = (key) => navigate(key === 'overview' ? bookingPath : `${bookingPath}/${key}`, { replace: true });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {back}
        <h2 className="text-lg font-extrabold text-gray-900">#{booking.bookingNumber}</h2>
        <Badge tone={statusTone(booking.status)}>{text(booking.status)}</Badge>
        <span className="text-sm text-gray-500">
          {booking.userId?.name || 'Unknown customer'} • {inr(booking.finalAmount)} • payment {text(booking.paymentStatus)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-2">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => open(key)} aria-current={current === key ? 'page' : undefined}
            className={`px-3 py-1.5 rounded-lg text-sm font-semibold cursor-pointer ${current === key ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            {label}
          </button>
        ))}
        {can('cancel', 'jobs.cancel') && (
          <Button variant="danger" className="ml-auto" onClick={() => setCancelling(true)}>Cancel booking</Button>
        )}
      </div>

      {!allowed && <Card><Empty>This is not available for a {text(booking.status)} booking.</Empty></Card>}
      {allowed && current !== 'overview' && (
        <BookingActions key={current} action={current} booking={booking} onClose={() => open('overview')} onDone={reload} />
      )}

      {current === 'overview' && (<>
        <div className="grid lg:grid-cols-2 gap-4">
          <Card title="Booking">
            <Row label="Service">{booking.serviceId?.title || booking.serviceName}</Row>
            <Row label="Category">{booking.categoryId?.title || booking.serviceCategory}</Row>
            <Row label="Scheduled">{formatDate(booking.scheduledDate)}</Row>
            <Row label="Slot">{formatSlot(booking)}</Row>
            <Row label="Booked on">{when(booking.createdAt)}</Row>
            <Row label="Address">
              {[address.addressLine1, address.addressLine2, address.landmark, address.city, address.state, address.pincode].filter(Boolean).join(', ')}
            </Row>
          </Card>
          <Card title="Payment">
            <Row label="Base price">{inr(booking.basePrice)}</Row>
            <Row label="Tax">{inr(booking.tax)}</Row>
            <Row label="Visiting charges">{inr(booking.visitingCharges)}</Row>
            {booking.penalty ? <Row label="Previous cancellation fee">{inr(booking.penalty)}</Row> : null}
            <Row label="Discount">{inr(booking.discount)}</Row>
            <Row label="Total">{inr(booking.finalAmount)}</Row>
            <Row label="Method">{text(booking.paymentMethod)}</Row>
            <Row label="Status">{text(booking.paymentStatus)}</Row>
            {booking.paymentId && <Row label="Payment ID">{booking.paymentId}</Row>}
            {booking.paymentStatus === 'success' && <Row label="Worker payout">{inr(booking.workerPayout)}</Row>}
            {booking.paymentStatus === 'success' && <Row label="Platform earning">{inr(booking.platformEarning)}</Row>}
          </Card>
          <Card title="Customer">
            <Person person={booking.userId} empty="Customer account not found." />
          </Card>
          <Card title="Assigned to">
            {booking.vendorId && <Person person={booking.vendorId} to={`/admin/vendors/${booking.vendorId._id}`} />}
            {booking.engineerId && <Person person={booking.engineerId} />}
            {(booking.workerId || (!booking.vendorId && !booking.engineerId)) && (
              <Person person={booking.workerId} empty="No one assigned yet." />
            )}
          </Card>
        </div>

        <Card title="Activity">
          {logs.error ? <ErrorBox error={logs.error} onRetry={logs.reload} />
            : !logs.data ? <Loading />
              : logs.data.length === 0 ? <Empty>No activity recorded.</Empty> : (
                <Table
                  rows={logs.data}
                  columns={[
                    { key: 'createdAt', label: 'When', render: (l) => when(l.createdAt) },
                    { key: 'action', label: 'Action', render: (l) => text(l.action) },
                    { key: 'status', label: 'Result' },
                    { key: 'reason', label: 'Reason' },
                  ]}
                />
              )}
        </Card>
      </>)}

      {cancelling && (
        <BookingActions action="cancel" booking={booking} onClose={() => setCancelling(false)} onDone={reload} />
      )}
    </div>
  );
};

export default BookingDetail;
