import React from 'react';
import Modal from './Modal';
import { formatDate, formatSlot } from '../utils/bookingFormat';

const formatText = (value) => (value ? String(value).replace(/_/g, ' ') : '—');

const DetailRow = ({ label, value }) => (
  <div className="flex justify-between gap-4 py-2 border-b border-gray-100 text-sm">
    <span className="text-gray-500">{label}</span>
    <span className="font-medium text-gray-900 text-right">{value || '—'}</span>
  </div>
);

const BookingDetailsModal = ({ booking, onClose }) => (
  <Modal
    isOpen={Boolean(booking)}
    onClose={onClose}
    title={booking?.bookingNumber ? `Booking #${booking.bookingNumber}` : 'Booking details'}
  >
    {booking && (
      <div>
        <DetailRow label="Service" value={booking.serviceId?.title || booking.serviceName || 'General Service'} />
        <DetailRow label="Status" value={formatText(booking.status).toUpperCase()} />
        <DetailRow label="Date" value={formatDate(booking.scheduledDate)} />
        <DetailRow label="Slot" value={formatSlot(booking)} />
        <DetailRow label="Booked on" value={formatDate(booking.createdAt)} />
        <DetailRow label="Customer" value={booking.userId?.name} />
        <DetailRow label="Customer phone" value={booking.userId?.phone} />
        <DetailRow label="Customer email" value={booking.userId?.email} />
        <DetailRow label="Worker" value={booking.workerId?.name || 'Pending Assignment'} />
        <DetailRow label="Worker phone" value={booking.workerId?.phone} />
        <DetailRow
          label="Address"
          value={[
            booking.address?.addressLine1,
            booking.address?.addressLine2,
            booking.address?.landmark,
            booking.address?.city,
            booking.address?.state,
            booking.address?.pincode,
          ].filter(Boolean).join(', ')}
        />
        <DetailRow label="Amount" value={`₹${booking.finalAmount}`} />
        <DetailRow label="Payment method" value={formatText(booking.paymentMethod)} />
        <DetailRow label="Payment status" value={formatText(booking.paymentStatus)} />
      </div>
    )}
  </Modal>
);

export default BookingDetailsModal;
