const mongoose = require('mongoose');
const BookingAssignmentConfig = require('../../models/BookingAssignmentConfig');
const Booking = require('../../models/Booking');
const OneTimeService = require('../../models/OneTimeService');
const Service = require('../../models/Service');
const Engineer = require('../../models/Engineer');
const Vendor = require('../../models/Vendor');
const Worker = require('../../models/Worker');
const bookingEligibility = require('../../services/bookingEligibility.service');

const sanitizeUpdatePayload = (body = {}, adminId = null) => {
  const payload = {};

  if (typeof body.label === 'string' && body.label.trim()) {
    payload.label = body.label.trim();
  }
  if (typeof body.isActive === 'boolean') payload.isActive = body.isActive;
  if (typeof body.autoAssignEnabled === 'boolean') payload.autoAssignEnabled = body.autoAssignEnabled;
  if (typeof body.adminApprovalRequired === 'boolean') payload.adminApprovalRequired = body.adminApprovalRequired;
  if (typeof body.allowPerBookingOverride === 'boolean') payload.allowPerBookingOverride = body.allowPerBookingOverride;
  if (typeof body.vendorApprovalRequired === 'boolean') payload.vendorApprovalRequired = body.vendorApprovalRequired;
  if (typeof body.adminFallbackEnabled === 'boolean') payload.adminFallbackEnabled = body.adminFallbackEnabled;
  if (typeof body.manualSelectionAllowed === 'boolean') payload.manualSelectionAllowed = body.manualSelectionAllowed;

  if (body.initialRadiusKm !== undefined) payload.initialRadiusKm = Math.max(1, Number(body.initialRadiusKm) || 10);
  if (body.radiusStepKm !== undefined) payload.radiusStepKm = Math.max(1, Number(body.radiusStepKm) || 15);
  if (body.maxRadiusKm !== undefined) {
    const minR = payload.initialRadiusKm || 10;
    payload.maxRadiusKm = Math.max(minR, Number(body.maxRadiusKm) || 50);
  }
  if (body.workerResponseTimeoutSec !== undefined) {
    payload.workerResponseTimeoutSec = Math.max(5, Number(body.workerResponseTimeoutSec) || 30);
  }
  if (body.totalSearchTimeoutSec !== undefined) {
    payload.totalSearchTimeoutSec = Math.max(15, Number(body.totalSearchTimeoutSec) || 180);
  }
  if (body.retryLimit !== undefined) payload.retryLimit = Math.max(1, Number(body.retryLimit) || 3);

  if (Array.isArray(body.priorityOrder)) {
    const allowed = BookingAssignmentConfig.POOL_KEYS;
    const seen = new Set();
    const order = [];
    for (const k of body.priorityOrder) {
      if (allowed.includes(k) && !seen.has(k)) {
        seen.add(k);
        order.push(k);
      }
    }
    for (const k of allowed) {
      if (!seen.has(k)) order.push(k);
    }
    payload.priorityOrder = order;
  }

  if (body.pools && typeof body.pools === 'object') {
    const norm = BookingAssignmentConfig.normalizeConfig({ pools: body.pools });
    payload.pools = norm.pools;

    // Mirror primary active pool's deliveryMode into legacy assignmentMode for compatibility
    const order = payload.priorityOrder || BookingAssignmentConfig.POOL_KEYS;
    const firstEnabled = order.find((k) => payload.pools[k]?.enabled);
    if (firstEnabled) {
      payload.assignmentMode = payload.pools[firstEnabled].deliveryMode === 'broadcast' ? 'broadcast' : 'sequential';
    }
  }

  if (['admin_queue', 'auto_cancel'].includes(body.fallbackOnNoMatch)) {
    payload.fallbackOnNoMatch = body.fallbackOnNoMatch;
    payload.adminFallbackEnabled = body.fallbackOnNoMatch === 'admin_queue';
  }
  if (['admin_queue', 'auto_cancel'].includes(body.fallbackOnAllRejected)) {
    payload.fallbackOnAllRejected = body.fallbackOnAllRejected;
  }
  if (typeof body.allowAutoCancelOnAdminTimeout === 'boolean') {
    payload.allowAutoCancelOnAdminTimeout = body.allowAutoCancelOnAdminTimeout;
  }

  if (adminId) payload.updatedBy = adminId;
  return payload;
};

/**
 * GET /api/admin/booking-dispatch-config
 * Returns Global Default config, all Per-Service overrides, and available services for selector.
 */
exports.getConfigs = async (req, res) => {
  try {
    const globalNormalized = await BookingAssignmentConfig.getEffectiveConfig(null);
    const serviceDocs = await BookingAssignmentConfig.find({ serviceId: { $ne: null } })
      .sort({ updatedAt: -1 })
      .lean();

    const [oneTimeServices, catalogServices] = await Promise.all([
      OneTimeService.find({ isActive: { $ne: false } }).select('_id name slug categoryId').sort({ name: 1 }).lean(),
      Service.find({ type: 'ONE_TIME' }).select('_id title slug categoryId').sort({ title: 1 }).lean()
    ]);

    const serviceMap = new Map();
    oneTimeServices.forEach((s) => {
      serviceMap.set(String(s._id), { _id: s._id, name: s.name, source: 'OneTimeService', categoryId: s.categoryId });
    });
    catalogServices.forEach((s) => {
      if (!serviceMap.has(String(s._id))) {
        serviceMap.set(String(s._id), { _id: s._id, name: s.title, source: 'Service', categoryId: s.categoryId });
      }
    });

    const serviceConfigs = serviceDocs.map((doc) => {
      const normalized = BookingAssignmentConfig.normalizeConfig(doc);
      const svcMeta = serviceMap.get(String(doc.serviceId));
      return {
        ...normalized,
        serviceName: svcMeta?.name || doc.label || 'Service Override'
      };
    });

    res.status(200).json({
      success: true,
      data: {
        globalConfig: globalNormalized,
        serviceConfigs,
        services: Array.from(serviceMap.values())
      }
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] getConfigs error:', error);
    res.status(500).json({ success: false, message: 'Failed to load booking dispatch settings' });
  }
};

/**
 * PUT /api/admin/booking-dispatch-config/default
 */
exports.upsertGlobalConfig = async (req, res) => {
  try {
    const update = sanitizeUpdatePayload(req.body, req.userId || req.user?._id);
    update.serviceId = null;
    if (!update.label) update.label = 'Global Booking Dispatch Policy';

    const doc = await BookingAssignmentConfig.findOneAndUpdate(
      { serviceId: null },
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Global booking dispatch settings saved',
      data: BookingAssignmentConfig.normalizeConfig(doc)
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] upsertGlobalConfig error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to save global dispatch settings' });
  }
};

/**
 * PUT /api/admin/booking-dispatch-config/service/:serviceId
 */
exports.upsertServiceConfig = async (req, res) => {
  try {
    const { serviceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(serviceId)) {
      return res.status(400).json({ success: false, message: 'Invalid serviceId' });
    }

    const update = sanitizeUpdatePayload(req.body, req.userId || req.user?._id);
    update.serviceId = new mongoose.Types.ObjectId(serviceId);

    const doc = await BookingAssignmentConfig.findOneAndUpdate(
      { serviceId: update.serviceId },
      { $set: update },
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Service booking dispatch override saved',
      data: BookingAssignmentConfig.normalizeConfig(doc)
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] upsertServiceConfig error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to save service dispatch settings' });
  }
};

/**
 * DELETE /api/admin/booking-dispatch-config/service/:serviceId
 */
exports.deleteServiceConfig = async (req, res) => {
  try {
    const { serviceId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(serviceId)) {
      return res.status(400).json({ success: false, message: 'Invalid serviceId' });
    }

    await BookingAssignmentConfig.findOneAndDelete({ serviceId });
    res.status(200).json({
      success: true,
      message: 'Service override removed; reverted to Global Default'
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] deleteServiceConfig error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete service override' });
  }
};

/**
 * GET /api/admin/booking-dispatch-config/bookings/:bookingId/candidates
 * Lists matching Independent Engineers, Vendors, and Field Workers for Admin review/dispatch.
 */
exports.getDispatchCandidates = async (req, res) => {
  try {
    const { bookingId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Invalid bookingId' });
    }
    const booking = await Booking.findById(bookingId).lean();
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const cfg = await BookingAssignmentConfig.getEffectiveConfig(booking.serviceId);
    const radiusKm = Math.max(Number(req.query.radiusKm) || cfg.maxRadiusKm || 50, 25);

    const relaxedPool = (base) => ({
      ...base,
      requireOnline: req.query.includeOffline === 'true' ? false : base.requireOnline,
      excludeBusy: req.query.includeBusy === 'true' ? false : base.excludeBusy
    });

    const [independentEngineers, vendors, workers] = await Promise.all([
      bookingEligibility.findEligibleEngineers(booking, relaxedPool(cfg.pools.independentEngineer), radiusKm, [], { engineerType: 'freelancer' }),
      bookingEligibility.findEligibleVendors(booking, relaxedPool({ ...cfg.pools.vendor, requireAvailableVendorEngineer: false }), radiusKm, []),
      bookingEligibility.findEligibleWorkersForBooking(booking, relaxedPool(cfg.pools.worker), radiusKm, [])
    ]);

    const vendorIds = vendors.map((v) => v._id);
    const vendorEngCounts = vendorIds.length
      ? await Engineer.aggregate([
        {
          $match: {
            vendorId: { $in: vendorIds },
            engineerType: 'vendor_engineer',
            vendorApprovalStatus: 'approved',
            approvalStatus: 'approved',
            isActive: { $ne: false }
          }
        },
        { $group: { _id: '$vendorId', count: { $sum: 1 } } }
      ])
      : [];
    const countMap = new Map(vendorEngCounts.map((r) => [String(r._id), r.count]));

    res.status(200).json({
      success: true,
      data: {
        effectiveConfig: cfg,
        radiusKm,
        independentEngineers: independentEngineers.slice(0, 25).map((e) => ({
          _id: e._id,
          name: e.name,
          phone: e.phone,
          status: e.status,
          rating: e.rating || 0,
          distance: e.distance,
          radiusInfo: e.radiusInfo || null
        })),
        vendors: vendors.slice(0, 25).map((v) => ({
          _id: v._id,
          name: v.businessName || v.name,
          phone: v.phone,
          isOnline: Boolean(v.isOnline),
          availability: v.availability,
          rating: v.rating || v.overallRating || 0,
          approvedEngineersCount: countMap.get(String(v._id)) || 0,
          distance: v.distance,
          radiusInfo: v.radiusInfo || null
        })),
        workers: workers.slice(0, 25).map((w) => ({
          _id: w._id,
          name: w.name,
          phone: w.phone,
          status: w.status,
          rating: w.rating || 0,
          vendorId: w.vendorId || null,
          distance: w.distance,
          radiusInfo: w.radiusInfo || null
        }))
      }
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] getDispatchCandidates error:', error);
    res.status(500).json({ success: false, message: 'Failed to load dispatch candidates' });
  }
};

/**
 * POST /api/admin/booking-dispatch-config/bookings/:bookingId/dispatch
 * Admin manually dispatches or directly assigns a booking:
 * - mode: 'auto_policy' | 'pool_dispatch' | 'direct_assign'
 * - poolType: 'independentEngineer' | 'vendor' | 'worker'
 * - deliveryMode: 'one_at_a_time' | 'broadcast'
 * - targetId & targetRole (for direct_assign or targeted pool_dispatch)
 */
exports.manualDispatchBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      return res.status(400).json({ success: false, message: 'Invalid bookingId' });
    }
    const { mode = 'pool_dispatch', poolType, deliveryMode, targetRole, targetId, priorityOrder, responseTimeoutSec } = req.body || {};

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const terminalStatuses = ['completed', 'closed', 'cancelled', 'refunded'];
    if (terminalStatuses.includes(booking.status)) {
      return res.status(400).json({ success: false, message: `Cannot dispatch a ${booking.status} booking` });
    }

    const dispatchOrchestrator = require('../../services/bookingDispatchOrchestrator');

    if (mode === 'direct_assign') {
      if (!targetId || !mongoose.Types.ObjectId.isValid(targetId) || !['engineer', 'vendor', 'worker'].includes(targetRole)) {
        return res.status(400).json({ success: false, message: 'Valid targetRole (engineer|vendor|worker) and targetId are required for direct assign' });
      }
      const result = await dispatchOrchestrator.adminDirectAssign(bookingId, {
        targetRole,
        targetId,
        adminId: req.userId || req.user?._id
      });
      return res.status(200).json({ success: true, message: `Assigned to ${targetRole}`, data: result });
    }

    const overridePolicy = {};
    if (Array.isArray(priorityOrder) && priorityOrder.length > 0) {
      overridePolicy.priorityOrder = priorityOrder;
    } else if (poolType && BookingAssignmentConfig.POOL_KEYS.includes(poolType)) {
      overridePolicy.priorityOrder = [poolType];
      overridePolicy.onlyPools = [poolType];
    }
    if (deliveryMode) overridePolicy.deliveryMode = deliveryMode;
    if (responseTimeoutSec) overridePolicy.responseTimeoutSec = Number(responseTimeoutSec);
    if (targetId && targetRole) {
      if (!mongoose.Types.ObjectId.isValid(targetId)) {
        return res.status(400).json({ success: false, message: 'Invalid targetId' });
      }
      overridePolicy.specificTarget = { targetRole, targetId };
    }
    overridePolicy.bypassAdminGate = true;

    const result = await dispatchOrchestrator.startDispatch(bookingId, overridePolicy);
    return res.status(200).json({
      success: true,
      message: result?.message || 'Booking dispatch started',
      data: result
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] manualDispatchBooking error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to dispatch booking' });
  }
};

/**
 * PATCH /api/admin/booking-dispatch-config/partner-radius/:roleType/:id
 * Admin override or reset-to-default for a Vendor, Engineer, or Worker's service radius.
 */
exports.updatePartnerRadius = async (req, res) => {
  try {
    const { roleType, id } = req.params;
    if (!['vendor', 'engineer', 'worker'].includes(roleType) || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid roleType or partner id' });
    }

    const useDefaultRadius = Boolean(req.body?.useDefaultRadius);
    const { getPlatformDefaultRadiusKm } = require('../../services/partnerPhoneOtp.service');
    const resolvedKm = useDefaultRadius
      ? await getPlatformDefaultRadiusKm()
      : Math.min(200, Math.max(1, Number(req.body?.serviceRadiusKm) || 10));

    let updated = null;
    if (roleType === 'vendor') {
      updated = await Vendor.findByIdAndUpdate(
        id,
        {
          $set: {
            'settings.useDefaultRadius': useDefaultRadius,
            'settings.serviceRange': resolvedKm,
            serviceRadiusKm: resolvedKm
          }
        },
        { new: true }
      ).select('name businessName settings serviceRadiusKm');
    } else if (roleType === 'engineer') {
      updated = await Engineer.findByIdAndUpdate(
        id,
        {
          $set: {
            'workLocations.useDefaultRadius': useDefaultRadius,
            'workLocations.serviceRadius': resolvedKm
          }
        },
        { new: true }
      ).select('name workLocations');
    } else {
      updated = await Worker.findByIdAndUpdate(
        id,
        {
          $set: {
            'workLocations.useDefaultRadius': useDefaultRadius,
            'workLocations.serviceRadius': resolvedKm
          }
        },
        { new: true }
      ).select('name workLocations');
    }

    if (!updated) {
      return res.status(404).json({ success: false, message: `${roleType} not found` });
    }

    return res.status(200).json({
      success: true,
      message: useDefaultRadius ? 'Reset to platform default distance' : `Custom distance set to ${resolvedKm} km`,
      data: { useDefaultRadius, serviceRadiusKm: resolvedKm, partner: updated }
    });
  } catch (error) {
    console.error('[BookingDispatchConfig] updatePartnerRadius error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update partner radius' });
  }
};
