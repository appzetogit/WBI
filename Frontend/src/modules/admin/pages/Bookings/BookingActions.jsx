import React, { useState, useEffect } from 'react';
import { FiXCircle } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { adminBookingService } from '../../../../services/adminBookingService';
import adminWorkerService from '../../../../services/adminWorkerService';
import { Card, Button, Field, Loading, Empty, Badge } from '../ControlCenter/ui';
import { inr, statusTone, inputCls } from '../ControlCenter/helpers';
import Select from '../../components/common/Select';

/**
 * The actions on one booking. Each is a tab of the booking page, except
 * cancel, which is the one popup. Mount with a `key` per action.
 */

const STATUSES = ['pending', 'searching_worker', 'confirmed', 'in_progress', 'completed', 'cancelled'];
const label = (value) => String(value || '—').replace(/_/g, ' ');

/** One request at a time, so a double click cannot send an action twice */
const useAction = (onDone, onClose) => {
  const [busy, setBusy] = useState(false);
  const run = async (call, success) => {
    setBusy(true);
    try {
      const res = await call();
      toast.success(res?.message || success);
      onDone();
      onClose();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
};

const useLoad = (load) => {
  const [state, setState] = useState({ loading: true, data: null });
  useEffect(() => {
    let alive = true;
    load()
      .then((res) => { if (alive) setState({ loading: false, data: res.success ? res.data : null }); })
      .catch(() => {
        toast.error('Failed to load details');
        if (alive) setState({ loading: false, data: null });
      });
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
};

const WorkerRow = ({ worker, detail, button, onClick, disabled }) => (
  <div className="p-3 border border-gray-200 rounded-xl flex items-center justify-between gap-3">
    <div>
      <p className="text-sm font-bold text-gray-900">{worker.name}</p>
      <p className="text-xs text-gray-500">{worker.phone} • {detail}</p>
    </div>
    <Button onClick={onClick} disabled={disabled}>{button}</Button>
  </div>
);

const Assign = ({ booking, busy, run }) => {
  const { loading, data } = useLoad(() => adminBookingService.getMatchingStatus(booking._id));
  if (loading) return <Loading />;
  return (
    <div className="space-y-4">
      <Card title="Auto assign" right={(
        <Button disabled={busy} onClick={() => run(() => adminBookingService.autoAssignProvider(booking._id), 'Search started in background')}>Start search</Button>
      )}>
        <p className="text-sm text-gray-500">Send this booking to nearby providers in the background.</p>
      </Card>
      <Card title={`Nearby providers (${data?.workersFound || 0})`}>
        {data?.eligibleWorkers?.length ? (
          <div className="space-y-2">
            {data.eligibleWorkers.map((worker) => (
              <WorkerRow key={worker._id} worker={worker} detail={`★ ${worker.rating || 'N/A'} • ${label(worker.status)}`} button="Assign" disabled={busy}
                onClick={() => run(() => adminBookingService.assignWorker(booking._id, worker._id), 'Technician assigned')} />
            ))}
          </div>
        ) : <Empty>No matching providers found nearby.</Empty>}
      </Card>
    </div>
  );
};

const Reassign = ({ booking, busy, run }) => {
  const { loading, data } = useLoad(() => adminWorkerService.getAllWorkers());
  const [search, setSearch] = useState('');
  if (loading) return <Loading />;
  const workers = (data?.data || data || []).filter((w) => `${w.name} ${w.phone}`.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <Card title="Choose a new worker">
      <div className="space-y-2">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or phone" className={inputCls} />
        {workers.length ? workers.map((worker) => (
          <WorkerRow key={worker._id} worker={worker} detail={`Experience: ${worker.experience || 'N/A'}`} button="Select" disabled={busy}
            onClick={() => run(() => adminBookingService.reassignWorker(booking._id, worker._id), 'Technician reassigned')} />
        )) : <Empty>No workers found.</Empty>}
      </div>
    </Card>
  );
};

const Status = ({ booking, busy, run }) => {
  const [status, setStatus] = useState(booking.status);
  const options = STATUSES.includes(booking.status) ? STATUSES : [booking.status, ...STATUSES];
  return (
    <Card title="Update booking status">
      <div className="max-w-sm space-y-3">
        <Field label="Booking status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} capitalize`}>
            {options.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </Select>
        </Field>
        <Button disabled={busy || status === booking.status} onClick={() => run(() => adminBookingService.updateStatus(booking._id, status), 'Status updated')}>Save changes</Button>
      </div>
    </Card>
  );
};

const Track = ({ booking }) => {
  const { loading, data } = useLoad(() => adminBookingService.getMatchingStatus(booking._id));
  if (loading) return <Loading />;
  if (!data) return <Card><Empty>Matching details are not available.</Empty></Card>;
  return (
    <div className="space-y-4">
      <Card title="Matching">
        <div className="grid sm:grid-cols-4 gap-3 text-sm">
          {[['Status', label(data.matchingStatus)], ['Radius scanned', `${data.currentRadius} km`], ['Broadcast attempts', data.requestsSent], ['Last attempt', label(data.lastAttemptStatus)]].map(([k, v]) => (
            <div key={k}>
              <div className="text-xs font-bold uppercase text-gray-400">{k}</div>
              <div className="font-semibold text-gray-900 capitalize">{v}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card title={`Routing history (${data.attempts?.length || 0})`}>
        {data.attempts?.length ? (
          <div className="space-y-2">
            {data.attempts.map((att, index) => (
              <div key={index} className="p-3 border border-gray-200 rounded-xl flex justify-between items-center">
                <div>
                  <p className="text-sm font-bold text-gray-800">{att.workerId?.name || `Worker ID: ${att.workerId}`}</p>
                  <p className="text-xs text-gray-500">Radius: {att.radiusKm} km • Round: {att.roundNumber}</p>
                </div>
                <Badge tone={statusTone(att.status === 'accepted' ? 'success' : att.status)}>{att.status}</Badge>
              </div>
            ))}
          </div>
        ) : <Empty>No broadcast attempts logged yet.</Empty>}
      </Card>
    </div>
  );
};

const Refund = ({ booking, busy, run }) => {
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const refundable = Math.max(Number(booking.finalAmount || 0) - Number(booking.refundedAmount || 0), 0);
  const value = amount.trim() === '' ? refundable : Number(amount);
  const change = (setter) => (e) => { setter(e.target.value); setConfirming(false); };

  const review = () => {
    if (!(value > 0) || value > refundable) return toast.error(`Enter an amount up to ₹${refundable.toFixed(2)}`);
    if (!reason.trim()) return toast.error('Give a reason for the refund');
    setConfirming(true);
  };
  const refund = () => run(() => adminBookingService.paymentAction(booking._id, 'refund', {
    amount: amount.trim() === '' ? undefined : value,
    reason: reason.trim()
  }), 'Refund issued');

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card title="Refund">
        <div className="space-y-3">
          <p className="text-sm text-gray-500">Refundable: <strong className="text-gray-900">{inr(refundable)}</strong></p>
          <Field label="Amount (blank = full)">
            <input type="number" min="0" step="0.01" value={amount} onChange={change(setAmount)} className={inputCls} />
          </Field>
          <Field label="Reason">
            <textarea value={reason} onChange={change(setReason)} className={`${inputCls} h-20 py-2 resize-none`} />
          </Field>
          {confirming ? (
            <div className="flex gap-2">
              <Button variant="danger" disabled={busy} onClick={refund}>Confirm refund of {inr(value)}</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirming(false)}>Back</Button>
            </div>
          ) : <Button variant="danger" disabled={busy || refundable <= 0} onClick={review}>Refund</Button>}
        </div>
      </Card>
      <Card title="Hold or release">
        <p className="text-sm text-gray-500 mb-3">Current payment status: <strong className="text-gray-900 capitalize">{label(booking.paymentStatus)}</strong></p>
        <div className="flex gap-2">
          <Button variant="ghost" disabled={busy} onClick={() => run(() => adminBookingService.paymentAction(booking._id, 'hold'), 'Payment held')}>Hold payment</Button>
          <Button disabled={busy} onClick={() => run(() => adminBookingService.paymentAction(booking._id, 'release'), 'Payment released')}>Release payment</Button>
        </div>
      </Card>
    </div>
  );
};

const Note = ({ booking, busy, run }) => {
  const [note, setNote] = useState('');
  return (
    <Card title="Add internal note">
      <div className="max-w-xl space-y-3">
        <Field label="Admin memo">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Type details to log..." className={`${inputCls} h-28 py-2 resize-none`} />
        </Field>
        <Button disabled={busy || !note.trim()} onClick={() => run(() => adminBookingService.addNote(booking._id, note), 'Note added')}>Save note</Button>
      </div>
    </Card>
  );
};

const CancelDialog = ({ booking, busy, run, onClose }) => {
  const [reason, setReason] = useState('');
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div role="dialog" aria-label="Cancel booking" className="bg-white rounded-2xl w-full max-w-sm shadow-2xl p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600">
            <FiXCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-black text-gray-900 leading-tight">Cancel Booking</h3>
            <p className="text-xs font-medium text-gray-500 mt-0.5">#{booking.bookingNumber || booking._id.slice(-6).toUpperCase()}</p>
          </div>
        </div>
        <Field label="Reason for cancellation">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Enter reason..." className={`${inputCls} h-24 py-2 resize-none`} />
        </Field>
        <div className="grid grid-cols-2 gap-3 mt-5">
          <Button variant="ghost" onClick={onClose}>Keep Booking</Button>
          <Button variant="danger" disabled={busy} onClick={() => {
            if (!reason.trim()) return toast.error('Please provide a reason');
            run(() => adminBookingService.cancelBooking(booking._id, reason), 'Booking cancelled successfully');
          }}>Confirm Cancel</Button>
        </div>
      </div>
    </div>
  );
};

const VIEWS = { assign: Assign, reassign: Reassign, status: Status, track: Track, refund: Refund, note: Note, cancel: CancelDialog };

const BookingActions = ({ action, booking, onClose, onDone }) => {
  const { busy, run } = useAction(onDone, onClose);
  const View = VIEWS[action];
  return View ? <View booking={booking} busy={busy} run={run} onClose={onClose} /> : null;
};

export default BookingActions;
