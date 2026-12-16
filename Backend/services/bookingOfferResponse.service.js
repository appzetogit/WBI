const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const BookingDispatchLog = require('../models/BookingDispatchLog');
const BookingRequest = require('../models/BookingRequest');
const BookingTimeline = require('../models/BookingTimeline');
const WorkerAssignmentAttempt = require('../models/WorkerAssignmentAttempt');
const Worker = require('../models/Worker');
const Engineer = require('../models/Engineer');
const Vendor = require('../models/Vendor');
const { getIO } = require('../sockets');
const { createNotification } = require('../controllers/notificationControllers/notificationController');
const orchestrator = require('./bookingDispatchOrchestrator');

const emitAlreadyTaken = (io, actorRole, actorId, bookingId) => {
  if (!io) return;
  const idStr = String(actorId);
  const payload = { bookingId, message: 'This booking request has expired or was already accepted.' };
  if (actorRole === 'worker') {
    io.to(`worker:${idStr}`).emit('worker:bookingAlreadyAssigned', payload);
  } else if (actorRole === 'engineer') {
    io.to(`engineer:${idStr}`).emit('engineer:bookingAlreadyAssigned', payload);
    io.to(`worker:${idStr}`).emit('worker:bookingAlreadyAssigned', payload);
  } else if (actorRole === 'vendor') {
    io.to(`vendor_${idStr}`).emit('booking_taken', payload);
  }
};

const emitCloseOthers = (io, bookingId, currentOffer, winnerId) => {
  if (!io || !currentOffer?.targetIds?.length) return;
  const winnerStr = String(winnerId);
  const others = currentOffer.targetIds.filter((id) => String(id) !== winnerStr);
  const role = currentOffer.targetRole;

  for (const otherId of others) {
    const idStr = String(otherId);
    const payload = { bookingId, message: 'This request was accepted by another professional.' };
    if (role === 'worker') {
      io.to(`worker:${idStr}`).emit('worker:bookingExpired', payload);
    } else if (role === 'engineer') {
      io.to(`engineer:${idStr}`).emit('engineer:bookingExpired', payload);
      io.to(`worker:${idStr}`).emit('worker:bookingExpired', payload);
    } else if (role === 'vendor') {
      io.to(`vendor:${idStr}`).emit('booking_taken', payload);
      io.to(`vendor_${idStr}`).emit('booking_taken', payload);
      io.to(`vendor_${idStr}`).emit('removeVendorBooking', { id: String(bookingId) });
    }
  }
};

/**
 * Atomic, conflict-free accept handler for Worker, Independent/Vendor Engineer, and Vendor.
 */
const acceptOffer = async ({ bookingId, actorRole, actorId, offerId = null }) => {
  if (!['worker', 'engineer', 'vendor'].includes(actorRole)) {
    return { ok: false, statusCode: 400, message: 'Invalid actorRole' };
  }

  const actorOid = new mongoose.Types.ObjectId(String(actorId));
  const now = new Date();
  const io = getIO();

  const existing = await Booking.findById(bookingId)
    .select('status currentOffer dispatchLock vendorId workerId engineerId notifiedWorkers notifiedVendors notifiedEngineers')
    .lean();

  if (!existing) {
    return { ok: false, statusCode: 404, message: 'Booking not found' };
  }

  const hasStructuredOffer = Boolean(existing.currentOffer?.offerId);
  const activeOffer = existing.currentOffer || null;

  const filter = {
    _id: bookingId,
    status: { $in: ['searching', 'searching_worker', 'requested'] },
    'dispatchLock.isLocked': { $ne: true }
  };

  if (hasStructuredOffer) {
    filter['currentOffer.offerId'] = offerId || activeOffer.offerId;
    filter['currentOffer.targetRole'] = actorRole;
    filter['currentOffer.targetIds'] = actorOid;
    filter.$or = [
      { 'currentOffer.expiresAt': { $gt: now } },
      { 'currentOffer.expiresAt': null }
    ];
  } else {
    // Legacy/fallback bookings without currentOffer
    if (actorRole === 'vendor') filter.vendorId = null;
    if (actorRole === 'worker') filter.$or = [{ workerId: null }, { workerId: { $exists: false } }];
    if (actorRole === 'engineer') filter.$or = [{ engineerId: null }, { engineerId: { $exists: false } }];
  }

  const setUpdate = {
    assignedRole: actorRole,
    acceptedAt: now,
    assignedAt: now,
    currentOffer: null,
    dispatchStopReason: null,
    adminApprovalStatus: 'auto_assigned',
    dispatchLock: {
      isLocked: true,
      lockedByRole: actorRole,
      lockedById: actorOid,
      lockedAt: now
    }
  };

  let actorDoc = null;
  if (actorRole === 'worker') {
    actorDoc = await Worker.findById(actorOid).select('name phone profilePhoto rating vendorId').lean();
    setUpdate.status = 'worker_assigned';
    setUpdate.workerId = actorOid;
    setUpdate.workerAcceptedAt = now;
    setUpdate.workerResponse = 'ACCEPTED';
    if (actorDoc?.vendorId) setUpdate.vendorId = actorDoc.vendorId;
  } else if (actorRole === 'engineer') {
    actorDoc = await Engineer.findById(actorOid).select('name phone profilePhoto rating vendorId engineerType').lean();
    setUpdate.status = 'worker_assigned';
    setUpdate.engineerId = actorOid;
    setUpdate.workerResponse = 'ACCEPTED';
    if (actorDoc?.vendorId) setUpdate.vendorId = actorDoc.vendorId;
  } else if (actorRole === 'vendor') {
    actorDoc = await Vendor.findById(actorOid).select('name businessName phone profilePhoto rating').lean();
    setUpdate.status = 'confirmed';
    setUpdate.vendorId = actorOid;
  }

  const booking = await Booking.findOneAndUpdate(filter, { $set: setUpdate }, { new: true });
  if (!booking) {
    emitAlreadyTaken(io, actorRole, actorId, bookingId);
    const takenMessage = actorRole === 'worker'
      ? 'This booking has already been accepted by another worker.'
      : actorRole === 'vendor'
        ? 'Sorry, this job has already been accepted by another vendor.'
        : 'This booking offer has expired or was already accepted by another professional.';
    return {
      ok: false,
      statusCode: actorRole === 'worker' ? 400 : 409,
      message: takenMessage
    };
  }

  const wonOfferId = activeOffer?.offerId || offerId;
  if (wonOfferId) {
    await orchestrator.clearOfferTimer(wonOfferId);
  }

  // Update attempt and dispatch logs
  if (wonOfferId) {
    await WorkerAssignmentAttempt.updateOne(
      { bookingId: booking._id, offerId: wonOfferId, targetRole: actorRole, targetId: actorOid },
      { $set: { status: 'accepted', respondedAt: now } }
    );
    await WorkerAssignmentAttempt.updateMany(
      {
        bookingId: booking._id,
        offerId: wonOfferId,
        status: 'sent',
        $or: [{ targetId: { $ne: actorOid } }, { targetRole: { $ne: actorRole } }]
      },
      { $set: { status: 'expired', reason: 'accepted_by_other_worker', respondedAt: now } }
    );
  }

  if (actorRole === 'worker') {
    await BookingDispatchLog.findOneAndUpdate(
      { bookingId: booking._id, workerId: actorOid },
      { $set: { status: 'ACCEPTED', acceptTime: now } }
    );
    await BookingDispatchLog.updateMany(
      { bookingId: booking._id, workerId: { $ne: actorOid }, status: 'NOTIFIED' },
      { $set: { status: 'MISSED_DUE_TO_OTHER_ACCEPT' } }
    );
    await Worker.findByIdAndUpdate(actorOid, { status: 'BUSY', availability: 'ON_JOB' });
  } else if (actorRole === 'vendor') {
    await Vendor.findByIdAndUpdate(actorOid, { availability: 'ON_JOB' });
    await BookingRequest.updateOne(
      { bookingId: booking._id, vendorId: actorOid },
      { $set: { status: 'ACCEPTED', respondedAt: now } }
    );
    await BookingRequest.updateMany(
      { bookingId: booking._id, vendorId: { $ne: actorOid }, status: { $in: ['PENDING', 'VIEWED'] } },
      { $set: { status: 'EXPIRED', respondedAt: now } }
    );
  }

  const actorName = actorDoc?.businessName || actorDoc?.name || 'Professional';
  await BookingTimeline.create({
    bookingId: booking._id,
    status: booking.status,
    title: actorRole === 'vendor' ? 'Vendor Accepted Request' : 'Professional Assigned',
    message: `${actorName} (${actorRole}) accepted the booking request.`,
    actorRole,
    actorId: actorOid
  });

  emitCloseOthers(io, booking._id, activeOffer, actorId);

  if (io) {
    io.to(`booking_${booking._id}`).emit('booking:workerAccepted', {
      bookingId: booking._id,
      status: booking.status,
      assignedRole: actorRole,
      worker: {
        id: actorOid,
        name: actorName,
        phone: actorDoc?.phone,
        photo: actorDoc?.profilePhoto,
        rating: actorDoc?.rating || 4.5
      }
    });
    if (booking.userId) {
      io.to(`user_${booking.userId}`).emit('booking_accepted', {
        bookingId: booking._id,
        status: booking.status,
        assignedRole: actorRole,
        workerName: actorName
      });
    }
    io.to('admin:wbi').emit('admin:workerAccepted', {
      bookingId: booking._id,
      assignedRole: actorRole,
      targetId: actorOid
    });
  }

  if (booking.userId) {
    await createNotification({
      userId: booking.userId,
      type: 'booking_accepted',
      title: 'Booking Confirmed!',
      message: `${actorName} has accepted your booking request.`,
      relatedId: booking._id,
      relatedType: 'booking'
    });
  }

  return { ok: true, statusCode: 200, booking };
};

/**
 * Reject an active offer without breaking concurrent or subsequent offers.
 */
const rejectOffer = async ({ bookingId, actorRole, actorId, offerId = null, reason = 'rejected_by_target' }) => {
  const actorOid = new mongoose.Types.ObjectId(String(actorId));
  const now = new Date();

  const booking = await Booking.findById(bookingId).select('status currentOffer dispatchLock').lean();
  if (!booking) {
    return { ok: false, statusCode: 404, message: 'Booking not found' };
  }

  const targetOfferId = offerId || booking.currentOffer?.offerId || null;

  const attemptFilter = {
    bookingId,
    status: 'sent',
    $or: [
      { targetRole: actorRole, targetId: actorOid },
      ...(actorRole === 'worker' ? [{ workerId: actorOid }] : []),
      ...(actorRole === 'engineer' ? [{ engineerId: actorOid }] : []),
      ...(actorRole === 'vendor' ? [{ vendorId: actorOid }] : [])
    ]
  };
  if (targetOfferId) attemptFilter.offerId = targetOfferId;

  const attempt = await WorkerAssignmentAttempt.findOneAndUpdate(
    attemptFilter,
    { $set: { status: 'rejected', reason, respondedAt: now } },
    { new: true }
  );

  if (actorRole === 'worker') {
    await BookingDispatchLog.findOneAndUpdate(
      { bookingId, workerId: actorOid, status: 'NOTIFIED' },
      { $set: { status: 'REJECTED', rejectTime: now } }
    );
  } else if (actorRole === 'vendor') {
    await BookingRequest.findOneAndUpdate(
      { bookingId, vendorId: actorOid, status: { $in: ['PENDING', 'VIEWED'] } },
      { $set: { status: 'REJECTED', rejectReason: reason, respondedAt: now } }
    );
  }

  if (!attempt && actorRole === 'worker') {
    const dispatchLog = await BookingDispatchLog.findOne({ bookingId, workerId: actorOid });
    if (!dispatchLog) {
      return { ok: false, statusCode: 400, message: 'No active offer found for this booking' };
    }
  }

  if (targetOfferId) {
    await orchestrator.continueAfterReject(bookingId, targetOfferId);
  }

  return { ok: true, statusCode: 200, message: 'Offer rejected' };
};

module.exports = {
  acceptOffer,
  rejectOffer
};
