import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiArrowLeft } from 'react-icons/fi';
import { hasAdminPermission } from '../../utils/adminPermissions';
import { formatDate, formatSlot } from '../../utils/bookingFormat';
import { Card, Button, Table, Loading, ErrorBox, Empty, Badge } from '../ControlCenter/ui';
import { useApi, inr, when, statusTone } from '../ControlCenter/helpers';
import BookingActions from './BookingActions';

// [action, label, permission]
const ACTIONS = [
  ['assign', 'Assign provider', 'jobs.assign'],
  ['reassign', 'Reassign worker', 'jobs.assign'],
  ['status', 'Update status', 'jobs.assign'],
  ['track', 'Track matching', 'jobs.read'],
  ['refund', 'Refund / hold', 'payments.refund'],
  ['note', 'Add note', 'jobs.assign'],
  ['cancel', 'Cancel booking', 'jobs.cancel'],
];

// These open as their own page: /admin/bookings/:id/<view>
const PAGES = ['assign', 'reassign', 'track'];
const CLOSED = ['completed', 'closed', 'cancelled', 'rejected', 'refunded'];

/** Whether an action makes sense for this booking as it stands */
const isAvailable = (key, booking) => {
  const closed = CLOSED.includes(String(booking.status).toLowerCase());
  if (key === 'assign') return !closed && !booking.workerId;
  if (key === 'reassign') return !closed && Boolean(booking.workerId);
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
    <Row label="Phone">{person.phone && <a href={`tel:${person.phone}`} className="hover:underline">{person.phone}</a>}</Row>
    {person.email && <Row label="Email">{person.email}</Row>}
    {person.rating ? <Row label="Rating">★ {person.rating}</Row> : null}
  </>
) : <Empty>{empty}</Empty>);

const BookingDetail = () => {
  const { bookingId, view } = useParams();
  const navigate = useNavigate();
  const [action, setAction] = useState(null);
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
  const actions = ACTIONS.filter(([key, , perm]) => hasAdminPermission(perm) && isAvailable(key, booking));
  const bookingPath = `/admin/bookings/${bookingId}`;

  if (view) {
    const allowed = PAGES.includes(view) && actions.some(([key]) => key === view);
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" onClick={() => navigate(bookingPath)}><FiArrowLeft /> Back to booking</Button>
          <h2 className="text-lg font-extrabold text-gray-900">#{booking.bookingNumber}</h2>
          <Badge tone={statusTone(booking.status)}>{text(booking.status)}</Badge>
        </div>
        {allowed ? (
          <BookingActions key={view} inline action={view} booking={booking} onClose={() => navigate(bookingPath)} onDone={reload} />
        ) : (
          <Card><Empty>This is not available for a {text(booking.status)} booking.</Empty></Card>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        {back}
        <h2 className="text-lg font-extrabold text-gray-900">#{booking.bookingNumber}</h2>
        <Badge tone={statusTone(booking.status)}>{text(booking.status)}</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {actions.map(([key, label]) => (
          <Button key={key} variant={key === 'cancel' ? 'danger' : 'ghost'} onClick={() => (PAGES.includes(key) ? navigate(`${bookingPath}/${key}`) : setAction(key))}>{label}</Button>
        ))}
      </div>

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
          {(booking.workerId || !booking.vendorId) && <Person person={booking.workerId} empty="No one assigned yet." />}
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

      {action && (
        <BookingActions
          key={action}
          action={action}
          booking={booking}
          onClose={() => setAction(null)}
          onDone={reload}
        />
      )}
    </div>
  );
};

export default BookingDetail;
