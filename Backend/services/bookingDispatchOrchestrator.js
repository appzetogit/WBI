const crypto = require('crypto');
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const BookingAssignmentConfig = require('../models/BookingAssignmentConfig');
const BookingAssignmentLog = require('../models/BookingAssignmentLog');
const BookingTimeline = require('../models/BookingTimeline');
const BookingDispatchLog = require('../models/BookingDispatchLog');
const BookingRequest = require('../models/BookingRequest');
const WorkerAssignmentAttempt = require('../models/WorkerAssignmentAttempt');
const Engineer = require('../models/Engineer');
const Vendor = require('../models/Vendor');
const Worker = require('../models/Worker');
const Cart = require('../models/Cart');
const { getIO } = require('../sockets');
const { createNotification } = require('../controllers/notificationControllers/notificationController');
const {
  sendNotificationToWorker,
  sendNotificationToEngineer,
  sendNotificationToVendor
} = require('./firebaseAdmin');
const bookingEligibility = require('./bookingEligibility.service');
const { bookingAssignmentQueue } = require('./queueService');

const POOL_LABELS = {
  independentEngineer: 'Independent Engineer',
  vendor: 'Vendor',
  worker: 'Field Worker'
};

// In-memory fallback timers keyed by offerId when Redis/BullMQ is unavailable (e.g., unit tests / local dev)
const fallbackTimers = new Map();

const clearOfferTimer = async (offerId) => {
  if (!offerId) return;
  const memTimer = fallbackTimers.get(offerId);
  if (memTimer) {
    clearTimeout(memTimer);
    fallbackTimers.delete(offerId);
  }
  try {
    const client = await bookingAssignmentQueue.client;
    if (client && client.status === 'ready') {
      const existing = await bookingAssignmentQueue.getJob(`dispatch-${offerId}`);
      if (existing) await existing.remove();
    }
  } catch (_) {
    // Non-fatal if Redis is offline
  }
};

const scheduleOfferTimer = async (bookingId, offerId, timeoutSec) => {
  const delayMs = Math.max(5, Number(timeoutSec) || 30) * 1000;
  try {
    const client = await bookingAssignmentQueue.client;
    if (client && client.status === 'ready') {
      await bookingAssignmentQueue.add(
        'processDispatchOfferTimeout',
        { bookingId: String(bookingId), offerId },
        { delay: delayMs, jobId: `dispatch-${offerId}`, removeOnComplete: true, removeOnFail: true }
      );
      return;
    }
  } catch (_) {
    // Fall back to in-process timer when Redis is unavailable
  }

  const timer = setTimeout(() => {
    fallbackTimers.delete(offerId);
    handleOfferTimeout(bookingId, offerId).catch((err) => {
      console.error('[DispatchOrchestrator] Fallback timer error:', err);
    });
  }, delayMs);
  if (typeof timer.unref === 'function') timer.unref();
  fallbackTimers.set(offerId, timer);
};

const maskPhone = (phone) => {
  if (!phone || phone.length < 4) return '******';
  return `${phone.slice(0, 3)} ******${phone.slice(-4)}`;
};

const buildBookingOfferPayload = (booking, candidate, { offerId, poolType, targetRole, deliveryMode, timeoutSec, expiresAt, round }) => {
  const userName = booking.userId?.name || booking.customerName || 'Customer';
  const userPhone = booking.userId?.phone || booking.customerPhone || '';
  const serviceName = booking.serviceName || booking.subServiceId?.name || booking.serviceCategory || 'Service Request';
  const addressArea = booking.address?.area || booking.address?.city || booking.address?.addressLine1 || 'Nearby Area';
  const fullAddress = booking.address?.fullAddress || booking.address?.addressLine1 || addressArea;

  return {
    bookingId: booking._id,
    id: booking._id,
    offerId,
    poolType,
    targetRole,
    deliveryMode,
    orderId: booking.bookingNumber,
    bookingNumber: booking.bookingNumber,
    customerName: userName,
    customerPhoneMasked: maskPhone(userPhone),
    serviceName,
    serviceCategory: booking.serviceCategory,
    brandName: booking.brandName,
    issueNames: booking.issueNames || [],
    packageNames: booking.packageNames || [],
    address: fullAddress,
    addressArea,
    fullAddress,
    lat: booking.address?.lat,
    lng: booking.address?.lng,
    distance: candidate.distance ?? 0,
    distanceKm: candidate.distance ?? 0,
    bookingType: booking.bookingType,
    scheduledDate: booking.scheduledDate,
    scheduledTime: booking.scheduledTimeSlot || booking.scheduledTime,
    price: booking.finalAmount || booking.basePrice || 0,
    totalAmount: booking.finalAmount || 0,
    estimatedPayout: booking.workerPayout || Math.round((booking.finalAmount || 0) * 0.8),
    paymentMode: booking.paymentMethod,
    notes: booking.userNotes,
    round,
    timeoutSec,
    expiresAt: expiresAt.toISOString(),
    acceptExpiresAt: expiresAt.toISOString(),
    playSound: true
  };
};

const emitOfferToTarget = async (booking, candidate, meta) => {
  const io = getIO();
  const idStr = String(candidate._id);
  const payload = buildBookingOfferPayload(booking, candidate, meta);
  const { targetRole } = meta;

  if (targetRole === 'worker') {
    if (io) {
      io.to(`worker:${idStr}`).emit('worker:newBookingRequest', payload);
      io.to(`worker_${idStr}`).emit('worker:newBookingRequest', payload);
    }
    sendNotificationToWorker(idStr, {
      title: meta.deliveryMode === 'one_at_a_time' ? 'Direct Service Request!' : 'New Service Request!',
      body: `${payload.serviceName} near ${payload.addressArea} (${payload.distanceKm} km away).`,
      data: {
        type: 'NEW_BOOKING_REQUEST',
        bookingId: String(booking._id),
        offerId: meta.offerId,
        targetRole: 'worker',
        link: '/worker/dashboard'
      }
    }).catch((err) => console.error('[DispatchOrchestrator] Worker FCM error:', err.message));
    return;
  }

  if (targetRole === 'engineer') {
    if (io) {
      io.to(`engineer:${idStr}`).emit('engineer:newBookingRequest', payload);
      io.to(`worker:${idStr}`).emit('worker:newBookingRequest', payload);
      io.to(`worker_${idStr}`).emit('worker:newBookingRequest', payload);
    }
    sendNotificationToEngineer(idStr, {
      title: meta.deliveryMode === 'one_at_a_time' ? 'New Service Request For You!' : 'New Service Request!',
      body: `${payload.serviceName} near ${payload.addressArea} (${payload.distanceKm} km away).`,
      data: {
        type: 'NEW_BOOKING_REQUEST',
        bookingId: String(booking._id),
        offerId: meta.offerId,
        targetRole: 'engineer',
        link: '/engineer/dashboard'
      }
    }).catch((err) => console.error('[DispatchOrchestrator] Engineer FCM error:', err.message));
    return;
  }

  if (targetRole === 'vendor') {
    await BookingRequest.findOneAndUpdate(
      { bookingId: booking._id, vendorId: candidate._id },
      {
        $set: {
          status: 'PENDING',
          wave: meta.round,
          distance: candidate.distance ?? 0,
          sentAt: new Date(),
          expiresAt: new Date(Date.now() + Math.max(meta.timeoutSec, 300) * 1000),
          socketDelivered: Boolean(io),
          respondedAt: null,
          rejectReason: null
        }
      },
      { upsert: true }
    );
    if (io) {
      io.to(`vendor:${idStr}`).emit('new_booking_request', payload);
      io.to(`vendor_${idStr}`).emit('new_booking_request', payload);
    }
    sendNotificationToVendor(idStr, {
      title: 'New Booking Request!',
      body: `${payload.serviceName} near ${payload.addressArea} (${payload.distanceKm} km away).`,
      data: {
        type: 'new_booking_request',
        bookingId: String(booking._id),
        offerId: meta.offerId,
        targetRole: 'vendor',
        link: '/vendor/booking-alerts'
      }
    }).catch((err) => console.error('[DispatchOrchestrator] Vendor FCM error:', err.message));
  }
};

const emitOfferExpiredToTargets = (bookingId, targetRole, targetIds = [], reasonMessage = 'Offer expired or no longer available.') => {
  const io = getIO();
  if (!io || !targetIds.length) return;
  for (const tid of targetIds) {
    const idStr = String(tid);
    if (targetRole === 'worker') {
      io.to(`worker:${idStr}`).emit('worker:bookingExpired', { bookingId, message: reasonMessage });
      io.to(`worker_${idStr}`).emit('worker:bookingExpired', { bookingId, message: reasonMessage });
    } else if (targetRole === 'engineer') {
      io.to(`engineer:${idStr}`).emit('engineer:bookingExpired', { bookingId, message: reasonMessage });
      io.to(`worker:${idStr}`).emit('worker:bookingExpired', { bookingId, message: reasonMessage });
      io.to(`worker_${idStr}`).emit('worker:bookingExpired', { bookingId, message: reasonMessage });
    } else if (targetRole === 'vendor') {
      io.to(`vendor:${idStr}`).emit('booking_taken', { bookingId, message: reasonMessage });
      io.to(`vendor_${idStr}`).emit('booking_taken', { bookingId, message: reasonMessage });
      io.to(`vendor_${idStr}`).emit('removeVendorBooking', { id: String(bookingId) });
    }
  }
};

const moveToAdminQueue = async (booking, reason, approvalStatus = 'auto_assign_failed') => {
  await Booking.updateOne(
    { _id: booking._id, status: { $in: ['pending', 'searching', 'searching_worker', 'admin_action_required'] } },
    {
      $set: {
        status: 'admin_action_required',
        adminApprovalStatus: approvalStatus,
        dispatchStopReason: reason,
        currentOffer: null
      },
      $push: {
        adminLog: {
          action: 'Routed to Admin Queue',
          reason,
          timestamp: new Date()
        }
      }
    }
  );

  await BookingTimeline.create({
    bookingId: booking._id,
    status: 'admin_action_required',
    title: 'Routed to Admin for Dispatch',
    message: reason,
    actorRole: 'system'
  });

  await BookingAssignmentLog.create({
    bookingId: booking._id,
    action: 'Routed To Admin',
    reason
  });

  const io = getIO();
  if (io) {
    io.to(`booking_${booking._id}`).emit('booking:noWorkerAvailable', {
      bookingId: booking._id,
      status: 'admin_action_required',
      message: reason
    });
    if (booking.userId) {
      const uid = String(booking.userId._id || booking.userId);
      io.to(`user_${uid}`).emit('booking_updated', {
        bookingId: booking._id,
        status: 'admin_action_required',
        message: 'Our team is assigning the right professional for your request.'
      });
    }
    io.to('admin').emit('admin:bookingActionRequired', {
      bookingId: booking._id,
      bookingNumber: booking.bookingNumber,
      serviceName: booking.serviceName,
      reason
    });
    io.to('admin:wbi').emit('admin:assignmentFailed', {
      bookingId: booking._id,
      reason
    });
  }

  return { status: 'admin_action_required', reason };
};

const cancelAndRestoreToCart = async (booking, reason) => {
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: { $in: ['pending', 'searching', 'searching_worker'] } },
    {
      $set: {
        status: 'cancelled',
        cancellationReason: reason,
        cancelledAt: new Date(),
        cancelledBy: 'system',
        dispatchStopReason: reason,
        currentOffer: null
      }
    },
    { new: true }
  );
  if (!updated) return { status: booking.status };

  if (updated.bookedItems && updated.bookedItems.length > 0 && updated.userId) {
    try {
      const cart = await Cart.findOne({ userId: updated.userId });
      const itemsToRestore = updated.bookedItems.map((item) => ({
        serviceId: item.serviceId,
        categoryId: item.categoryId,
        title: item.title,
        description: item.description,
        icon: item.icon,
        price: item.price,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        vendorId: item.vendorId,
        card: item.card
      }));
      if (cart) {
        cart.items.push(...itemsToRestore);
        await cart.save();
      } else {
        await Cart.create({ userId: updated.userId, items: itemsToRestore });
      }
    } catch (cartErr) {
      console.error('[DispatchOrchestrator] Cart restore error:', cartErr.message);
    }
  }

  await BookingTimeline.create({
    bookingId: updated._id,
    status: 'cancelled',
    title: 'No Professional Available',
    message: reason,
    actorRole: 'system'
  });

  if (updated.userId) {
    await createNotification({
      userId: updated.userId,
      type: 'booking_cancelled',
      title: 'No Technician Available',
      message: 'We could not find an available professional right now. Your items have been restored to your cart.',
      relatedId: updated._id,
      relatedType: 'booking'
    });
  }

  const io = getIO();
  if (io) {
    io.to(`booking_${updated._id}`).emit('booking:noWorkerAvailable', { bookingId: updated._id, message: reason });
    if (updated.userId) {
      io.to(`user_${updated.userId}`).emit('booking_search_failed', { bookingId: updated._id, message: reason });
    }
    io.to('admin:wbi').emit('admin:assignmentFailed', { bookingId: updated._id, reason });
  }

  return { status: 'cancelled', reason };
};

const resolveEnabledPools = (config, overridePolicy = {}) => {
  const order = Array.isArray(overridePolicy.priorityOrder) && overridePolicy.priorityOrder.length
    ? overridePolicy.priorityOrder
    : config.priorityOrder;

  return order.filter((key) => {
    if (Array.isArray(overridePolicy.onlyPools)) {
      return overridePolicy.onlyPools.includes(key);
    }
    return Boolean(config.pools?.[key]?.enabled);
  });
};

const getExcludedIdsForPool = async (bookingId, poolType) => {
  const attempts = await WorkerAssignmentAttempt.find({ bookingId, poolType }).select('targetId workerId engineerId vendorId').lean();
  const ids = new Set();
  for (const a of attempts) {
    const id = a.targetId || a.engineerId || a.vendorId || a.workerId;
    if (id) ids.add(String(id));
  }
  return Array.from(ids);
};

const dispatchSpecificTarget = async (booking, config, { targetRole, targetId }) => {
  let candidate = null;
  if (targetRole === 'engineer') {
    candidate = await Engineer.findById(targetId).select('name phone location address').lean();
  } else if (targetRole === 'vendor') {
    candidate = await Vendor.findById(targetId).select('name businessName phone location address').lean();
  } else if (targetRole === 'worker') {
    candidate = await Worker.findById(targetId).select('name phone location address').lean();
  }
  if (!candidate) {
    return moveToAdminQueue(booking, `Selected ${targetRole} could not be found.`);
  }

  const offerId = crypto.randomUUID();
  const timeoutSec = 45;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + timeoutSec * 1000);
  const poolType = targetRole === 'engineer' ? 'independentEngineer' : targetRole;

  await WorkerAssignmentAttempt.create({
    bookingId: booking._id,
    targetRole,
    targetId: candidate._id,
    poolType,
    offerId,
    workerId: targetRole === 'worker' ? candidate._id : null,
    engineerId: targetRole === 'engineer' ? candidate._id : null,
    vendorId: targetRole === 'vendor' ? candidate._id : null,
    roundNumber: 1,
    radiusKm: config.initialRadiusKm,
    status: 'sent',
    distanceKm: 0,
    sentAt: now,
    expiresAt
  });

  const notifyField = targetRole === 'engineer'
    ? 'notifiedEngineers'
    : targetRole === 'vendor'
      ? 'notifiedVendors'
      : 'notifiedWorkers';

  await Booking.updateOne(
    { _id: booking._id },
    {
      $set: {
        status: 'searching_worker',
        currentOffer: {
          offerId,
          poolType,
          targetRole,
          targetIds: [candidate._id],
          deliveryMode: 'one_at_a_time',
          tierIndex: 0,
          round: 1,
          radiusKm: config.initialRadiusKm,
          sentAt: now,
          expiresAt,
          isSpecificTarget: true,
          overridePolicy: null
        }
      },
      $addToSet: { [notifyField]: candidate._id }
    }
  );

  await emitOfferToTarget(booking, { ...candidate, distance: 0 }, {
    offerId,
    poolType,
    targetRole,
    deliveryMode: 'one_at_a_time',
    timeoutSec,
    expiresAt,
    round: 1
  });

  await scheduleOfferTimer(booking._id, offerId, timeoutSec);
  return { status: 'searching_worker', offerId, targetRole, targetId: candidate._id };
};

/**
 * Core step runner: picks candidates for the active tier/radius, issues either a
 * single-target offer (one_at_a_time) or batch offer (broadcast), and advances across
 * radii and enabled pools until assigned or exhausted.
 */
const dispatchStep = async (bookingId, { tierIndex = 0, radiusKm = null, round = 1, overridePolicy = {}, lastReason = null } = {}) => {
  const booking = await Booking.findById(bookingId)
    .populate({ path: 'subServiceId', strictPopulate: false })
    .populate({ path: 'userId', select: 'name phone', strictPopulate: false });

  if (!booking) return { status: 'not_found' };
  if (!['searching', 'searching_worker'].includes(booking.status) || booking.dispatchLock?.isLocked) {
    return { status: booking.status };
  }

  const config = await BookingAssignmentConfig.getEffectiveConfig(booking.serviceId?._id || booking.serviceId);
  const enabledPools = resolveEnabledPools(config, overridePolicy);

  if (tierIndex >= enabledPools.length) {
    const finalReason = lastReason || 'No eligible or available professionals accepted the request.';
    if (config.fallbackOnNoMatch === 'auto_cancel' && config.fallbackOnAllRejected === 'auto_cancel') {
      return cancelAndRestoreToCart(booking, finalReason);
    }
    return moveToAdminQueue(booking, finalReason);
  }

  const poolType = enabledPools[tierIndex];
  const basePoolCfg = config.pools[poolType] || {};
  const poolConfig = {
    ...basePoolCfg,
    deliveryMode: overridePolicy.deliveryMode || basePoolCfg.deliveryMode || 'one_at_a_time',
    responseTimeoutSec: overridePolicy.responseTimeoutSec || basePoolCfg.responseTimeoutSec || 30
  };

  const maxCandidates = Math.max(1, Number(poolConfig.maxCandidates) || 5);
  const alreadyTried = await WorkerAssignmentAttempt.countDocuments({ bookingId: booking._id, poolType });
  if (alreadyTried >= maxCandidates) {
    const reason = `${POOL_LABELS[poolType]} pool limit (${maxCandidates}) reached with no acceptance.`;
    return dispatchStep(bookingId, {
      tierIndex: tierIndex + 1,
      radiusKm: config.initialRadiusKm,
      round: 1,
      overridePolicy,
      lastReason: reason
    });
  }

  const excludeIds = await getExcludedIdsForPool(booking._id, poolType);
  const startRadius = Math.max(1, Number(radiusKm) || config.initialRadiusKm || 10);
  const stepKm = Math.max(1, Number(config.radiusStepKm) || 15);
  const maxKm = Math.max(startRadius, Number(config.maxRadiusKm) || 50);

  let candidates = [];
  let matchedRadius = startRadius;
  for (let r = startRadius; r <= maxKm; r += stepKm) {
    matchedRadius = r;
    candidates = await bookingEligibility.findEligibleForPool(booking, poolType, poolConfig, r, excludeIds);
    if (candidates.length > 0) break;
    if (r + stepKm > maxKm && r < maxKm) {
      // Final boundary check at exact maxKm
      const boundary = await bookingEligibility.findEligibleForPool(booking, poolType, poolConfig, maxKm, excludeIds);
      if (boundary.length > 0) {
        matchedRadius = maxKm;
        candidates = boundary;
        break;
      }
    }
  }

  if (candidates.length === 0) {
    const svcLabel = booking.serviceName || booking.serviceCategory || 'this service';
    const reason = `No eligible ${POOL_LABELS[poolType]} found for ${svcLabel} within ${maxKm} km.`;
    await BookingAssignmentLog.create({
      bookingId: booking._id,
      action: 'Pool Exhausted',
      reason,
      metadata: { poolType, maxRadiusKm: maxKm }
    });
    return dispatchStep(bookingId, {
      tierIndex: tierIndex + 1,
      radiusKm: config.initialRadiusKm,
      round: 1,
      overridePolicy,
      lastReason: reason
    });
  }

  const remainingCap = Math.max(1, maxCandidates - alreadyTried);
  const isOneAtATime = poolConfig.deliveryMode === 'one_at_a_time';
  const batch = isOneAtATime ? [candidates[0]] : candidates.slice(0, remainingCap);

  const offerId = crypto.randomUUID();
  const timeoutSec = Math.max(5, Number(poolConfig.responseTimeoutSec) || 30);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + timeoutSec * 1000);
  const targetRole = batch[0].targetRole || (poolType === 'independentEngineer' ? 'engineer' : poolType);

  await WorkerAssignmentAttempt.insertMany(
    batch.map((c) => ({
      bookingId: booking._id,
      targetRole,
      targetId: c._id,
      poolType,
      offerId,
      workerId: targetRole === 'worker' ? c._id : null,
      engineerId: targetRole === 'engineer' ? c._id : null,
      vendorId: targetRole === 'vendor' ? c._id : null,
      roundNumber: round,
      radiusKm: matchedRadius,
      status: 'sent',
      distanceKm: c.distance ?? matchedRadius,
      sentAt: now,
      expiresAt
    }))
  );

  if (targetRole === 'worker') {
    await BookingDispatchLog.insertMany(
      batch.map((c) => ({
        bookingId: booking._id,
        workerId: c._id,
        distance: c.distance ?? matchedRadius,
        notificationTime: now,
        dispatchWave: round,
        status: 'NOTIFIED'
      }))
    );
  }

  const notifyField = targetRole === 'engineer'
    ? 'notifiedEngineers'
    : targetRole === 'vendor'
      ? 'notifiedVendors'
      : 'notifiedWorkers';

  const targetIds = batch.map((c) => c._id);
  await Booking.updateOne(
    { _id: booking._id },
    {
      $set: {
        status: 'searching_worker',
        currentWave: round,
        waveStartedAt: now,
        expiresAt,
        currentOffer: {
          offerId,
          poolType,
          targetRole,
          targetIds,
          deliveryMode: poolConfig.deliveryMode,
          tierIndex,
          round,
          radiusKm: matchedRadius,
          sentAt: now,
          expiresAt,
          isSpecificTarget: false,
          overridePolicy: Object.keys(overridePolicy).length ? overridePolicy : null
        }
      },
      $addToSet: { [notifyField]: { $each: targetIds } }
    }
  );

  await BookingAssignmentLog.create({
    bookingId: booking._id,
    action: 'Offer Dispatched',
    metadata: {
      offerId,
      poolType,
      targetRole,
      deliveryMode: poolConfig.deliveryMode,
      count: batch.length,
      radiusKm: matchedRadius,
      round
    }
  });

  const io = getIO();
  if (io) {
    io.to(`booking_${booking._id}`).emit('booking:workersFound', {
      count: batch.length,
      poolType,
      deliveryMode: poolConfig.deliveryMode,
      round,
      workers: batch.map((c) => ({
        id: c._id,
        name: c.name || c.businessName,
        role: targetRole,
        rating: c.rating || c.overallRating || 4.5,
        distance: c.distance
      }))
    });
  }

  await Promise.all(
    batch.map((candidate) =>
      emitOfferToTarget(booking, candidate, {
        offerId,
        poolType,
        targetRole,
        deliveryMode: poolConfig.deliveryMode,
        timeoutSec,
        expiresAt,
        round
      })
    )
  );

  await scheduleOfferTimer(booking._id, offerId, timeoutSec);

  return {
    status: 'searching_worker',
    offerId,
    poolType,
    targetRole,
    deliveryMode: poolConfig.deliveryMode,
    dispatchedCount: batch.length,
    radiusKm: matchedRadius
  };
};

/**
 * Start dispatch for a booking according to BookingAssignmentConfig.
 */
const startDispatch = async (bookingId, overridePolicy = {}) => {
  const booking = await Booking.findById(bookingId)
    .populate({ path: 'subServiceId', strictPopulate: false })
    .populate({ path: 'userId', select: 'name phone', strictPopulate: false });

  if (!booking) throw new Error('Booking not found');

  const terminalOrAssigned = ['worker_assigned', 'assigned', 'accepted', 'confirmed', 'journey_started', 'arrived', 'visited', 'service_started', 'in_progress', 'completed', 'closed', 'cancelled', 'refunded'];
  if (terminalOrAssigned.includes(booking.status) || booking.dispatchLock?.isLocked) {
    return { status: booking.status, skipped: true };
  }

  // Prevent duplicate dispatch runs if an active offer is already live unless admin forced re-dispatch
  if (
    !overridePolicy.bypassAdminGate &&
    booking.currentOffer?.offerId &&
    booking.currentOffer?.expiresAt &&
    new Date(booking.currentOffer.expiresAt) > new Date()
  ) {
    return { status: booking.status, offerId: booking.currentOffer.offerId, alreadyActive: true };
  }

  const config = await BookingAssignmentConfig.getEffectiveConfig(booking.serviceId?._id || booking.serviceId);

  if (!overridePolicy.bypassAdminGate) {
    if (!config.autoAssignEnabled) {
      return moveToAdminQueue(booking, 'Auto-dispatch is disabled by Admin Booking Dispatch Settings.', 'pending');
    }
    if (config.adminApprovalRequired) {
      return moveToAdminQueue(booking, 'Admin approval is required before dispatching this booking.', 'pending');
    }
  }

  // Clear any prior active timer when admin manually restarts dispatch
  if (booking.currentOffer?.offerId) {
    await clearOfferTimer(booking.currentOffer.offerId);
    await WorkerAssignmentAttempt.updateMany(
      { bookingId: booking._id, offerId: booking.currentOffer.offerId, status: 'sent' },
      { $set: { status: 'expired', reason: 'superseded_by_admin_dispatch', respondedAt: new Date() } }
    );
    emitOfferExpiredToTargets(booking._id, booking.currentOffer.targetRole, booking.currentOffer.targetIds, 'Request reassigned by admin.');
  }

  if (overridePolicy.specificTarget) {
    return dispatchSpecificTarget(booking, config, overridePolicy.specificTarget);
  }

  const enabledPools = resolveEnabledPools(config, overridePolicy);
  if (enabledPools.length === 0) {
    return moveToAdminQueue(booking, 'No target pools (Independent Engineer, Vendor, or Field Worker) are enabled.');
  }

  await Booking.updateOne(
    { _id: booking._id },
    {
      $set: {
        status: 'searching_worker',
        dispatchStopReason: null,
        currentOffer: null
      }
    }
  );

  await BookingTimeline.create({
    bookingId: booking._id,
    status: 'searching_worker',
    title: 'Dispatch Started',
    message: `Routing to ${enabledPools.map((p) => POOL_LABELS[p]).join(' -> ')}.`,
    actorRole: overridePolicy.bypassAdminGate ? 'admin' : 'system'
  });

  const io = getIO();
  if (io) {
    io.to(`booking_${booking._id}`).emit('booking:searchStarted', {
      status: 'searching_worker',
      message: 'Finding the best professional for your request...',
      radius: config.initialRadiusKm
    });
    io.to('admin:wbi').emit('admin:bookingSearching', { bookingId: booking._id });
  }

  return dispatchStep(booking._id, {
    tierIndex: 0,
    radiusKm: config.initialRadiusKm,
    round: 1,
    overridePolicy
  });
};

/**
 * Called by BullMQ or fallback timer when an offer window expires.
 */
const handleOfferTimeout = async (bookingId, offerId) => {
  const booking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      status: { $in: ['searching', 'searching_worker'] },
      'dispatchLock.isLocked': { $ne: true },
      'currentOffer.offerId': offerId
    },
    { $set: { currentOffer: null } },
    { new: false }
  );
  if (!booking || !booking.currentOffer) return;

  const { targetRole, targetIds, poolType, tierIndex, round, radiusKm, deliveryMode, isSpecificTarget, overridePolicy } = booking.currentOffer;

  await WorkerAssignmentAttempt.updateMany(
    { bookingId: booking._id, offerId, status: 'sent' },
    { $set: { status: 'timeout', reason: 'offer_timeout', respondedAt: new Date() } }
  );

  if (targetRole === 'worker') {
    await BookingDispatchLog.updateMany(
      { bookingId: booking._id, dispatchWave: round, status: 'NOTIFIED' },
      { $set: { status: 'TIMEOUT', timeout: true } }
    );
  } else if (targetRole === 'vendor') {
    await BookingRequest.updateMany(
      { bookingId: booking._id, vendorId: { $in: targetIds || [] }, status: { $in: ['PENDING', 'VIEWED'] } },
      { $set: { status: 'EXPIRED', respondedAt: new Date() } }
    );
  }

  emitOfferExpiredToTargets(booking._id, targetRole, targetIds, 'Request timed out.');

  if (isSpecificTarget) {
    return moveToAdminQueue(booking, `Selected ${targetRole} did not respond in time.`);
  }

  const config = await BookingAssignmentConfig.getEffectiveConfig(booking.serviceId);
  const poolCfg = config.pools[poolType] || {};
  const isBroadcast = (deliveryMode || poolCfg.deliveryMode) === 'broadcast';
  const nextRadius = isBroadcast ? (Number(radiusKm) || config.initialRadiusKm) + config.radiusStepKm : radiusKm;
  const advanceTier = isBroadcast && nextRadius > config.maxRadiusKm;

  return dispatchStep(booking._id, {
    tierIndex: advanceTier ? (tierIndex || 0) + 1 : (tierIndex || 0),
    radiusKm: advanceTier ? config.initialRadiusKm : nextRadius,
    round: (round || 1) + 1,
    overridePolicy: overridePolicy || {},
    lastReason: `${POOL_LABELS[poolType] || poolType} did not respond in time.`
  });
};

/**
 * Called after a candidate rejects an offer. Advances immediately if no pending targets remain on offerId.
 */
const continueAfterReject = async (bookingId, offerId) => {
  const booking = await Booking.findById(bookingId);
  if (!booking || !['searching', 'searching_worker'].includes(booking.status) || booking.dispatchLock?.isLocked) {
    return;
  }

  if (offerId && booking.currentOffer?.offerId === offerId) {
    const remaining = await WorkerAssignmentAttempt.countDocuments({
      bookingId: booking._id,
      offerId,
      status: 'sent'
    });
    if (remaining > 0) return;

    await clearOfferTimer(offerId);

    const cleared = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        status: { $in: ['searching', 'searching_worker'] },
        'dispatchLock.isLocked': { $ne: true },
        'currentOffer.offerId': offerId
      },
      { $set: { currentOffer: null } },
      { new: false }
    );
    if (!cleared || !cleared.currentOffer) return;

    const { targetRole, poolType, tierIndex, round, radiusKm, deliveryMode, isSpecificTarget, overridePolicy } = cleared.currentOffer;

    if (isSpecificTarget) {
      return moveToAdminQueue(cleared, `Selected ${targetRole} declined the request.`);
    }

    const config = await BookingAssignmentConfig.getEffectiveConfig(cleared.serviceId);
    const poolCfg = config.pools[poolType] || {};
    const isBroadcast = (deliveryMode || poolCfg.deliveryMode) === 'broadcast';
    const nextRadius = isBroadcast ? (Number(radiusKm) || config.initialRadiusKm) + config.radiusStepKm : radiusKm;
    const advanceTier = isBroadcast && nextRadius > config.maxRadiusKm;

    return dispatchStep(cleared._id, {
      tierIndex: advanceTier ? (tierIndex || 0) + 1 : (tierIndex || 0),
      radiusKm: advanceTier ? config.initialRadiusKm : nextRadius,
      round: (round || 1) + 1,
      overridePolicy: overridePolicy || {},
      lastReason: `All notified ${POOL_LABELS[poolType] || poolType} candidates declined.`
    });
  }
};

/**
 * Admin direct assignment to a specific Engineer, Vendor, or Field Worker.
 */
const adminDirectAssign = async (bookingId, { targetRole, targetId, adminId = null }) => {
  const existing = await Booking.findById(bookingId);
  if (!existing) throw new Error('Booking not found');

  if (existing.currentOffer?.offerId) {
    await clearOfferTimer(existing.currentOffer.offerId);
    await WorkerAssignmentAttempt.updateMany(
      { bookingId: existing._id, offerId: existing.currentOffer.offerId, status: 'sent' },
      { $set: { status: 'expired', reason: 'admin_direct_assigned', respondedAt: new Date() } }
    );
    emitOfferExpiredToTargets(existing._id, existing.currentOffer.targetRole, existing.currentOffer.targetIds, 'Booking assigned by admin.');
  }

  const now = new Date();
  const oid = new mongoose.Types.ObjectId(String(targetId));
  const setFields = {
    assignedRole: targetRole,
    assignedAt: now,
    acceptedAt: now,
    currentOffer: null,
    dispatchStopReason: null,
    adminApprovalStatus: 'approved',
    dispatchLock: {
      isLocked: true,
      lockedByRole: targetRole,
      lockedById: oid,
      lockedAt: now
    }
  };

  let targetName = 'Professional';
  if (targetRole === 'engineer') {
    const eng = await Engineer.findById(oid);
    if (!eng) throw new Error('Engineer not found');
    targetName = eng.name;
    setFields.engineerId = oid;
    setFields.workerId = null;
    setFields.vendorId = eng.vendorId || null;
    setFields.status = 'worker_assigned';
    setFields.workerResponse = 'ACCEPTED';
  } else if (targetRole === 'vendor') {
    const vendor = await Vendor.findById(oid);
    if (!vendor) throw new Error('Vendor not found');
    targetName = vendor.businessName || vendor.name;
    setFields.vendorId = oid;
    setFields.workerId = null;
    setFields.engineerId = null;
    setFields.status = 'confirmed';
  } else if (targetRole === 'worker') {
    const worker = await Worker.findById(oid);
    if (!worker) throw new Error('Worker not found');
    targetName = worker.name;
    setFields.workerId = oid;
    setFields.engineerId = null;
    setFields.vendorId = worker.vendorId || null;
    setFields.status = 'worker_assigned';
    setFields.workerResponse = 'ACCEPTED';
    await Worker.updateOne({ _id: oid }, { $set: { status: 'BUSY', availability: 'ON_JOB' } });
  } else {
    throw new Error('Invalid targetRole');
  }

  const updated = await Booking.findByIdAndUpdate(
    bookingId,
    {
      $set: setFields,
      $push: {
        adminLog: {
          action: `Direct Assign (${targetRole})`,
          reason: `Assigned by admin${adminId ? ` (${adminId})` : ''} to ${targetName}`,
          timestamp: now
        }
      }
    },
    { new: true }
  );

  await BookingTimeline.create({
    bookingId,
    status: updated.status,
    title: 'Assigned by Admin',
    message: `Admin assigned ${targetName} (${targetRole}).`,
    actorRole: 'admin',
    actorId: adminId || null
  });

  const tid = String(oid);
  const io = getIO();
  if (io) {
    io.to(`booking_${bookingId}`).emit('booking:assigned', { bookingId, targetRole, targetId: tid, name: targetName });
    if (targetRole === 'engineer') {
      io.to(`engineer:${tid}`).emit('booking:assigned', { bookingId, serviceName: updated.serviceName });
    } else if (targetRole === 'vendor') {
      io.to(`vendor_${tid}`).emit('new_booking_request', { bookingId, serviceName: updated.serviceName, assignedByAdmin: true });
    } else if (targetRole === 'worker') {
      io.to(`worker_${tid}`).emit('new_job_assigned', { bookingId, serviceName: updated.serviceName });
    }
    io.to('admin:wbi').emit('admin:workerAccepted', { bookingId, targetRole, targetId: tid });
  }

  if (targetRole === 'engineer') {
    sendNotificationToEngineer(tid, {
      title: 'New Booking Assigned',
      body: `Admin assigned you to ${updated.serviceName || 'a service request'}.`,
      data: { type: 'booking_assigned', bookingId: String(bookingId) }
    }).catch(() => {});
  } else if (targetRole === 'vendor') {
    sendNotificationToVendor(tid, {
      title: 'New Booking Assigned',
      body: `Admin assigned ${updated.serviceName || 'a booking'} to you. Please assign an engineer.`,
      data: { type: 'booking_assigned', bookingId: String(bookingId) }
    }).catch(() => {});
  } else if (targetRole === 'worker') {
    sendNotificationToWorker(tid, {
      title: 'New Job Assigned',
      body: `Admin assigned you to ${updated.serviceName || 'a service request'}.`,
      data: { type: 'job_assigned', bookingId: String(bookingId) }
    }).catch(() => {});
  }

  return updated;
};

module.exports = {
  startDispatch,
  dispatchStep,
  handleOfferTimeout,
  continueAfterReject,
  adminDirectAssign,
  clearOfferTimer
};
