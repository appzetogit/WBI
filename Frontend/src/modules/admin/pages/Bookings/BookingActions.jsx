import React, { useState, useEffect } from 'react';
import { FiXCircle } from 'react-icons/fi';
import { toast } from 'react-hot-toast';
import { adminBookingService } from '../../../../services/adminBookingService';
import adminWorkerService from '../../../../services/adminWorkerService';

const LOADERS = {
  assign: (id) => adminBookingService.getMatchingStatus(id),
  track: (id) => adminBookingService.getMatchingStatus(id),
  logs: (id) => adminBookingService.getLogs(id),
  payment: (id) => adminBookingService.getPayment(id),
};

/**
 * The popups for one action on one booking (assign, status, refund, cancel ...).
 * Mount it with a `key` per action so each opens fresh.
 */
const BookingActions = ({ action, booking, onClose, onDone, inline = false }) => {
  const [modalData, setModalData] = useState(null);
  const [modalLoading, setModalLoading] = useState(Boolean(LOADERS[action]) || action === 'reassign');
  const [workersList, setWorkersList] = useState([]);
  const [adminNoteText, setAdminNoteText] = useState('');
  const [statusToUpdate, setStatusToUpdate] = useState(booking.status);
  const [cancellationReason, setCancellationReason] = useState('');

  const selectedBooking = booking;
  const selectedBookingForCancel = booking;
  const activeModal = action;
  const showCancelModal = action === 'cancel';
  const showActions = action !== 'cancel';
  // The popups close themselves by clearing these
  const setActiveModal = (value) => { if (!value) onClose(); };
  const setShowCancelModal = (value) => { if (!value) onClose(); };
  const setSelectedBooking = () => {};
  const setSelectedBookingForCancel = () => {};

  useEffect(() => {
    const load = LOADERS[action]
      ? LOADERS[action](booking._id).then((res) => { if (res.success) setModalData(res.data); })
      : action === 'reassign'
        ? adminWorkerService.getAllWorkers().then((res) => { if (res.success) setWorkersList(res.data.data || res.data || []); })
        : null;
    load?.catch(() => toast.error('Failed to load details')).finally(() => setModalLoading(false));
  }, [action, booking._id]);

  return (
    <>
        {/* Cancel Modal */}
        {showCancelModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl relative">
              <div className="p-5">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600">
                    <FiXCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-gray-900 leading-tight">Cancel Booking</h3>
                    <p className="text-xs font-medium text-gray-500 mt-0.5">#{selectedBookingForCancel?.bookingNumber || selectedBookingForCancel?._id?.slice(-6).toUpperCase()}</p>
                  </div>
                </div>
                
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">Reason for cancellation</label>
                  <textarea 
                    value={cancellationReason}
                    onChange={(e) => setCancellationReason(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:ring-2 focus:ring-red-500 focus:border-red-500 bg-gray-50 transition-all min-h-[100px] resize-none"
                    placeholder="Enter reason..."
                  ></textarea>
                </div>

                <div className="grid grid-cols-2 gap-3 mt-6">
                  <button 
                    onClick={() => {
                      setShowCancelModal(false);
                      setCancellationReason('');
                      setSelectedBookingForCancel(null);
                    }}
                    className="py-2.5 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    Keep Booking
                  </button>
                  <button 
                    onClick={async () => {
                      if (!cancellationReason.trim()) {
                        toast.error('Please provide a reason');
                        return;
                      }
                      try {
                        toast.loading('Cancelling...', { id: 'cancel' });
                        await adminBookingService.cancelBooking(selectedBookingForCancel._id, cancellationReason);
                        toast.success('Booking cancelled successfully', { id: 'cancel' });
                        setShowCancelModal(false);
                        setCancellationReason('');
                        setSelectedBookingForCancel(null);
                        onDone();
                      } catch (error) {
                        toast.error(error.message || 'Failed to cancel', { id: 'cancel' });
                      }
                    }}
                    className="py-2.5 rounded-xl bg-red-600 text-white text-sm font-bold hover:bg-red-700 shadow-md active:scale-95 transition-all"
                  >
                    Confirm Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Action Modals System */}
        {showActions && (
          <div className={inline ? '' : 'fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto'}>
            <div className={inline ? 'bg-white rounded-xl border border-gray-200 shadow-sm' : 'bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl relative max-h-[90vh] flex flex-col'}>
              {/* Header */}
              <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                <h3 className="font-black text-gray-800 text-sm uppercase tracking-wide">
                  {activeModal === 'assign' && 'Assign Provider'}
                  {activeModal === 'reassign' && 'Reassign Worker'}
                  {activeModal === 'track' && 'Track Proximity'}
                  {activeModal === 'status' && 'Update Booking Status'}
                  {activeModal === 'payment' && 'Payment Information'}
                  {activeModal === 'refund' && 'Payment Actions'}
                  {activeModal === 'customer' && 'Contact Customer'}
                  {activeModal === 'worker' && 'Contact Technician'}
                  {activeModal === 'logs' && 'Booking Action Logs'}
                  {activeModal === 'note' && 'Add Internal Note'}
                </h3>
                {!inline && (
                <button 
                  type="button"
                  onClick={() => { setActiveModal(null); setSelectedBooking(null); setModalData(null); }}
                  className="text-gray-400 hover:text-gray-600 transition-colors p-1"
                >
                  ✕
                </button>
                )}
              </div>

              {/* Content */}
              <div className="flex-1 p-5 overflow-y-auto text-xs text-gray-700 space-y-4">
                {modalLoading ? (
                  <div className="flex justify-center items-center py-12">
                    <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                ) : (
                  <>
                    {/* Assign Provider Modal */}
                    {activeModal === 'assign' && (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center bg-green-50 p-3 rounded-xl border border-green-100/50 mb-2">
                          <div>
                            <h4 className="font-bold text-green-900">Auto Assign System</h4>
                            <p className="text-[10px] text-green-600 font-medium">Trigger background search queue</p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                toast.loading('Starting auto-assign...', { id: 'auto' });
                                await adminBookingService.autoAssignProvider(selectedBooking._id);
                                toast.success('Search started in background!', { id: 'auto' });
                                setActiveModal(null);
                                onDone();
                              } catch (err) {
                                toast.error(err.message || 'Failed to auto-assign', { id: 'auto' });
                              }
                            }}
                            className="px-3 py-1.5 bg-green-500 text-white font-bold rounded-lg hover:bg-green-600 transition-all text-[10px]"
                          >
                            Trigger Auto
                          </button>
                        </div>

                        <h4 className="font-black text-gray-800 uppercase tracking-wider text-[10px] border-b border-gray-200 pb-1">Nearby Proximity Candidates ({modalData?.workersFound || 0})</h4>
                        {modalData?.eligibleWorkers && modalData.eligibleWorkers.length > 0 ? (
                          <div className={inline ? 'space-y-2' : 'space-y-2 max-h-60 overflow-y-auto pr-1'}>
                            {modalData.eligibleWorkers.map((worker) => (
                              <div key={worker._id} className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between hover:bg-gray-100/50 transition-all">
                                <div>
                                  <p className="font-bold text-gray-900">{worker.name}</p>
                                  <p className="text-[10px] text-gray-400">{worker.phone} • ★ {worker.rating || 'N/A'}</p>
                                  <span className={`inline-block px-1.5 py-0.5 rounded text-[8px] font-bold uppercase mt-1 ${worker.status === 'ONLINE' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>{worker.status}</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      toast.loading('Assigning technician...', { id: 'assign_man' });
                                      await adminBookingService.assignWorker(selectedBooking._id, worker._id);
                                      toast.success('Technician assigned successfully!', { id: 'assign_man' });
                                      setActiveModal(null);
                                      onDone();
                                    } catch (err) {
                                      toast.error(err.message || 'Assignment failed', { id: 'assign_man' });
                                    }
                                  }}
                                  className="px-2.5 py-1 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-all text-[10px]"
                                >
                                  Assign
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-gray-400 text-center py-4">No matching candidates found in database logs.</p>
                        )}
                      </div>
                    )}

                    {/* Reassign Worker Modal */}
                    {activeModal === 'reassign' && (
                      <div className="space-y-3">
                        <h4 className="font-black text-gray-800 uppercase tracking-wider text-[10px] border-b border-gray-200 pb-1">System Technicians ({workersList.length})</h4>
                        <div className={inline ? 'space-y-2' : 'space-y-2 max-h-60 overflow-y-auto pr-1'}>
                          {workersList.map((worker) => (
                            <div key={worker._id} className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between">
                              <div>
                                <p className="font-bold text-gray-900">{worker.name}</p>
                                <p className="text-[10px] text-gray-400">{worker.phone} • Experience: {worker.experience || 'N/A'}</p>
                              </div>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    toast.loading('Reassigning technician...', { id: 'reassign_man' });
                                    await adminBookingService.reassignWorker(selectedBooking._id, worker._id);
                                    toast.success('Technician reassigned successfully!', { id: 'reassign_man' });
                                    setActiveModal(null);
                                    onDone();
                                  } catch (err) {
                                    toast.error(err.message || 'Reassignment failed', { id: 'reassign_man' });
                                  }
                                }}
                                className="px-2.5 py-1 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 transition-all text-[10px]"
                              >
                                Select
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Track Proximity Modal */}
                    {activeModal === 'track' && modalData && (
                      <div className="space-y-3">
                        <div className="bg-gray-50 p-3 rounded-xl space-y-2 border border-gray-200">
                          <p><strong>Proximity Status:</strong> <span className="uppercase font-bold text-indigo-600">{modalData.matchingStatus}</span></p>
                          <p><strong>Radius Scanned:</strong> {modalData.currentRadius} KM</p>
                          <p><strong>Total Broadcast Attempts:</strong> {modalData.requestsSent}</p>
                          <p><strong>Last Attempt:</strong> <span className="font-bold text-gray-800">{modalData.lastAttemptStatus}</span></p>
                        </div>
                        <h4 className="font-black text-gray-800 uppercase tracking-wider text-[10px] border-b border-gray-200 pb-1">Historical Routing Pipeline ({modalData.attempts?.length || 0})</h4>
                        <div className={inline ? 'space-y-1.5' : 'space-y-1.5 max-h-40 overflow-y-auto pr-1'}>
                          {modalData.attempts && modalData.attempts.length > 0 ? (
                            modalData.attempts.map((att, index) => (
                              <div key={index} className="p-2 border border-gray-200 bg-gray-50 rounded-lg flex justify-between items-center text-[10px]">
                                <div>
                                  <p className="font-bold text-gray-700">{att.workerId?.name || 'Worker ID: ' + att.workerId}</p>
                                  <p className="text-gray-400">Radius: {att.radiusKm} KM • Round: {att.roundNumber}</p>
                                </div>
                                <span className={`px-1.5 py-0.5 rounded font-bold uppercase text-[8px] ${att.status === 'accepted' ? 'bg-green-100 text-green-700' : att.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{att.status}</span>
                              </div>
                            ))
                          ) : (
                            <p className="text-gray-400 text-center py-2">No broadcast attempts logged yet.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Update Status Modal */}
                    {activeModal === 'status' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block font-bold text-gray-700 uppercase tracking-wider text-[10px] mb-1">Select Booking Status</label>
                          <select
                            value={statusToUpdate}
                            onChange={(e) => setStatusToUpdate(e.target.value)}
                            className="w-full border border-gray-200 rounded-xl p-2.5 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-green-500/20 text-xs"
                          >
                            <option value="pending">Pending</option>
                            <option value="searching_worker">Searching Worker</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="in_progress">In Progress</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              toast.loading('Updating booking status...', { id: 'status_update' });
                              await adminBookingService.updateStatus(selectedBooking._id, statusToUpdate);
                              toast.success('Status updated successfully!', { id: 'status_update' });
                              setActiveModal(null);
                              onDone();
                            } catch (err) {
                              toast.error(err.message || 'Failed to update status', { id: 'status_update' });
                            }
                          }}
                          className="w-full py-2.5 bg-green-500 text-white font-bold rounded-xl hover:bg-green-600 transition-all text-xs"
                        >
                          Save Changes
                        </button>
                      </div>
                    )}

                    {/* View Payment Modal */}
                    {activeModal === 'payment' && modalData && (
                      <div className="space-y-3">
                        <div className="bg-gray-50 p-3 rounded-xl space-y-1.5 border border-gray-200">
                          <p className="flex justify-between"><span>Base Price:</span> <strong>₹{modalData.basePrice}</strong></p>
                          <p className="flex justify-between"><span>Tax:</span> <strong>₹{modalData.tax}</strong></p>
                          <p className="flex justify-between"><span>Visiting Charges:</span> <strong>₹{modalData.visitingCharges}</strong></p>
                          <p className="flex justify-between"><span>Penalty:</span> <strong>₹{modalData.penalty}</strong></p>
                          <p className="flex justify-between text-red-500"><span>Discount:</span> <strong>-₹{modalData.discount}</strong></p>
                          <div className="h-px bg-gray-200 my-1"></div>
                          <p className="flex justify-between text-sm font-bold text-gray-900"><span>Total Amount:</span> <span>₹{modalData.finalAmount}</span></p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded-xl space-y-1.5 border border-gray-200">
                          <p><strong>Payment Status:</strong> <span className={`uppercase font-bold ${modalData.paymentStatus === 'success' ? 'text-green-600' : 'text-yellow-600'}`}>{modalData.paymentStatus}</span></p>
                          <p><strong>Payment Method:</strong> <span className="uppercase">{modalData.paymentMethod || 'N/A'}</span></p>
                          <p><strong>Transaction/Payment ID:</strong> {modalData.paymentId || 'N/A'}</p>
                        </div>
                        {modalData.paymentStatus === 'success' && (
                          <div className="bg-teal-50/50 p-3 rounded-xl space-y-1.5 border border-teal-100 text-xs">
                            <p className="text-[10px] font-bold text-teal-800 uppercase tracking-wider mb-1">Fare Splitting Summary</p>
                            <p className="flex justify-between text-teal-900"><span>Worker Payout (Technician):</span> <strong>₹{(modalData.workerPayout || 0).toLocaleString()}</strong></p>
                            <p className="flex justify-between text-teal-900"><span>Platform Earning (Admin Split):</span> <strong>₹{(modalData.platformEarning || 0).toLocaleString()}</strong></p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Refund / Hold Modal */}
                    {activeModal === 'refund' && (
                      <div className="space-y-3">
                        <p className="text-gray-500 text-[10px] uppercase font-bold text-center">Manage Financial Actions for Payment</p>
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              // Real refund: amount (blank = everything refundable) + reason for the audit log
                              const refundable = Number(selectedBooking.finalAmount || 0) - Number(selectedBooking.refundedAmount || 0);
                              const amountText = window.prompt(`Refund amount in ₹ (max ₹${refundable.toFixed(2)}; blank = full)`, '');
                              if (amountText === null) return;
                              const reason = window.prompt('Reason for the refund:');
                              if (!reason) return;
                              try {
                                toast.loading('Initiating refund...', { id: 'payment' });
                                const res = await adminBookingService.paymentAction(selectedBooking._id, 'refund', {
                                  amount: amountText.trim() === '' ? undefined : Number(amountText),
                                  reason
                                });
                                toast.success(res?.message || 'Refund issued', { id: 'payment' });
                                setActiveModal(null);
                                onDone();
                              } catch (err) {
                                toast.error(err.message || 'Action failed', { id: 'payment' });
                              }
                            }}
                            className="py-2 bg-red-50 text-red-600 hover:bg-red-100 font-bold rounded-lg transition-all"
                          >
                            Refund
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                toast.loading('Holding payment...', { id: 'payment' });
                                await adminBookingService.paymentAction(selectedBooking._id, 'hold');
                                toast.success('Payment held!', { id: 'payment' });
                                setActiveModal(null);
                                onDone();
                              } catch (err) {
                                toast.error(err.message || 'Action failed', { id: 'payment' });
                              }
                            }}
                            className="py-2 bg-yellow-50 text-yellow-600 hover:bg-yellow-100 font-bold rounded-lg transition-all"
                          >
                            Hold
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                toast.loading('Releasing payment...', { id: 'payment' });
                                await adminBookingService.paymentAction(selectedBooking._id, 'release');
                                toast.success('Payment released!', { id: 'payment' });
                                setActiveModal(null);
                                onDone();
                              } catch (err) {
                                toast.error(err.message || 'Action failed', { id: 'payment' });
                              }
                            }}
                            className="py-2 bg-green-50 text-green-600 hover:bg-green-100 font-bold rounded-lg transition-all"
                          >
                            Release
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Contact Customer Modal */}
                    {activeModal === 'customer' && (
                      <div className="space-y-3 text-center">
                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                          <h4 className="font-bold text-gray-900 text-sm">{selectedBooking.userId?.name || 'Customer'}</h4>
                          <p className="text-gray-500 font-bold text-base mt-2">{selectedBooking.userId?.phone || selectedBooking.customerPhone || 'N/A'}</p>
                        </div>
                        <div className="flex gap-2">
                          <a
                            href={`tel:${selectedBooking.userId?.phone || selectedBooking.customerPhone}`}
                            className="flex-1 py-2.5 bg-green-500 text-white font-bold rounded-xl text-center hover:bg-green-600 transition-all flex items-center justify-center gap-2"
                          >
                            📞 Call Now
                          </a>
                          <a
                            href={`https://wa.me/${selectedBooking.userId?.phone || selectedBooking.customerPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-2.5 bg-blue-500 text-white font-bold rounded-xl text-center hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
                          >
                            💬 WhatsApp
                          </a>
                        </div>
                      </div>
                    )}

                    {/* Contact Worker Modal */}
                    {activeModal === 'worker' && (
                      <div className="space-y-3 text-center">
                        {selectedBooking.workerId ? (
                          <>
                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                              <h4 className="font-bold text-gray-900 text-sm">{selectedBooking.workerId.name}</h4>
                              <p className="text-gray-500 font-bold text-base mt-2">{selectedBooking.workerId.phone || 'N/A'}</p>
                            </div>
                            <div className="flex gap-2">
                              <a
                                href={`tel:${selectedBooking.workerId.phone}`}
                                className="flex-1 py-2.5 bg-green-500 text-white font-bold rounded-xl text-center hover:bg-green-600 transition-all flex items-center justify-center gap-2"
                              >
                                📞 Call Worker
                              </a>
                              <a
                                href={`https://wa.me/${selectedBooking.workerId.phone}`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 py-2.5 bg-blue-500 text-white font-bold rounded-xl text-center hover:bg-blue-600 transition-all flex items-center justify-center gap-2"
                              >
                                💬 WhatsApp
                              </a>
                            </div>
                          </>
                        ) : (
                          <p className="text-gray-400 py-4">No worker currently assigned to this booking.</p>
                        )}
                      </div>
                    )}

                    {/* View Logs Modal */}
                    {activeModal === 'logs' && modalData && (
                      <div className="space-y-3">
                        <h4 className="font-black text-gray-800 uppercase tracking-wider text-[10px] border-b border-gray-200 pb-1">Dispatch & Event Logs</h4>
                        <div className={inline ? 'space-y-2' : 'space-y-2 max-h-60 overflow-y-auto pr-1'}>
                          {modalData.length > 0 ? (
                            modalData.map((log, index) => (
                              <div key={index} className="p-2 border border-gray-200 bg-gray-50 rounded-lg text-[10px]">
                                <div className="flex justify-between items-center font-bold">
                                  <span className="text-gray-700">{log.action}</span>
                                  <span className={`text-[8px] font-bold ${log.status === 'SUCCESS' ? 'text-green-600' : 'text-red-500'}`}>{log.status}</span>
                                </div>
                                {log.reason && <p className="text-red-500 mt-0.5">Reason: {log.reason}</p>}
                                <p className="text-[9px] text-gray-400 mt-1">
                                  {new Date(log.createdAt).toLocaleString()}
                                </p>
                              </div>
                            ))
                          ) : (
                            <p className="text-gray-400 text-center py-4">No activity logs recorded.</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Add Admin Note Modal */}
                    {activeModal === 'note' && (
                      <div className="space-y-3">
                        <div>
                          <label className="block font-bold text-gray-700 uppercase tracking-wider text-[10px] mb-1.5">Enter Admin Memo</label>
                          <textarea
                            value={adminNoteText}
                            onChange={(e) => setAdminNoteText(e.target.value)}
                            placeholder="Type details to log..."
                            className="w-full border border-gray-200 rounded-xl p-3 bg-gray-50 focus:outline-none focus:ring-2 focus:ring-green-500/20 text-xs min-h-[80px] resize-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!adminNoteText.trim()) {
                              toast.error('Note cannot be empty');
                              return;
                            }
                            try {
                              toast.loading('Saving internal note...', { id: 'note' });
                              await adminBookingService.addNote(selectedBooking._id, adminNoteText);
                              toast.success('Admin note appended!', { id: 'note' });
                              setAdminNoteText('');
                              setActiveModal(null);
                              onDone();
                            } catch (err) {
                              toast.error(err.message || 'Failed to save note', { id: 'note' });
                            }
                          }}
                          className="w-full py-2.5 bg-green-500 text-white font-bold rounded-xl hover:bg-green-600 transition-all text-xs"
                        >
                          Save Memo
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
    </>
  );
};

export default BookingActions;
