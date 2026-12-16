const mongoose = require('mongoose');

const POOL_KEYS = ['independentEngineer', 'vendor', 'worker'];
const DELIVERY_MODES = ['one_at_a_time', 'broadcast'];
const MATCH_LEVELS = ['sub_service', 'category'];
const WORKER_SCOPES = ['all', 'independent_only', 'vendor_linked_only'];
const VENDOR_FLOWS = ['vendor_assigns_engineer', 'direct_to_vendor_engineer'];
const FALLBACK_ACTIONS = ['admin_queue', 'auto_cancel'];

const poolBaseFields = {
  enabled: { type: Boolean, default: false },
  deliveryMode: { type: String, enum: DELIVERY_MODES, default: 'one_at_a_time' },
  responseTimeoutSec: { type: Number, default: 30, min: 5, max: 600 },
  maxCandidates: { type: Number, default: 5, min: 1, max: 100 },
  strictServiceMatch: { type: Boolean, default: true },
  matchLevel: { type: String, enum: MATCH_LEVELS, default: 'sub_service' },
  requireOnline: { type: Boolean, default: true },
  excludeBusy: { type: Boolean, default: true },
  maxActiveJobs: { type: Number, default: 3, min: 1, max: 50 }
};

const bookingAssignmentConfigSchema = new mongoose.Schema({
  // Scope: null = Global Default, ObjectId = Per-Service override
  serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', default: null },
  categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'ServiceCategory', default: null },
  label: { type: String, trim: true, default: 'Global Booking Dispatch Policy' },
  isActive: { type: Boolean, default: true },

  // Legacy / shared radius & timeout defaults (kept in sync for compatibility)
  initialRadiusKm: { type: Number, default: 10, min: 1, max: 3000 },
  maxRadiusKm: { type: Number, default: 50, min: 1, max: 3000 },
  radiusStepKm: { type: Number, default: 15, min: 1, max: 1000 },
  workerResponseTimeoutSec: { type: Number, default: 30, min: 5, max: 600 },
  totalSearchTimeoutSec: { type: Number, default: 180, min: 15, max: 3600 },
  maxWorkersPerRound: { type: Number, default: 10, min: 1, max: 100 },
  assignmentMode: { type: String, enum: ['sequential', 'broadcast'], default: 'sequential' },

  // Master Admin Toggles
  autoAssignEnabled: { type: Boolean, default: true },
  adminApprovalRequired: { type: Boolean, default: false },
  allowPerBookingOverride: { type: Boolean, default: true },
  vendorApprovalRequired: { type: Boolean, default: false },
  adminFallbackEnabled: { type: Boolean, default: true },
  manualSelectionAllowed: { type: Boolean, default: true },
  retryLimit: { type: Number, default: 3, min: 1, max: 20 },

  // Ordered priority across supply pools (admin decides who gets requested first)
  priorityOrder: {
    type: [{ type: String, enum: POOL_KEYS }],
    default: ['independentEngineer', 'vendor', 'worker']
  },

  // Per-pool granular toggles
  pools: {
    independentEngineer: {
      ...poolBaseFields,
      enabled: { type: Boolean, default: false },
      deliveryMode: { type: String, enum: DELIVERY_MODES, default: 'one_at_a_time' }
    },
    vendor: {
      ...poolBaseFields,
      enabled: { type: Boolean, default: false },
      deliveryMode: { type: String, enum: DELIVERY_MODES, default: 'one_at_a_time' },
      responseTimeoutSec: { type: Number, default: 45, min: 5, max: 600 },
      matchLevel: { type: String, enum: MATCH_LEVELS, default: 'category' },
      requireOnline: { type: Boolean, default: false },
      excludeBusy: { type: Boolean, default: false },
      requireAvailableVendorEngineer: { type: Boolean, default: true },
      vendorAssignmentFlow: { type: String, enum: VENDOR_FLOWS, default: 'vendor_assigns_engineer' }
    },
    worker: {
      ...poolBaseFields,
      enabled: { type: Boolean, default: true },
      deliveryMode: { type: String, enum: DELIVERY_MODES, default: 'broadcast' },
      maxCandidates: { type: Number, default: 10, min: 1, max: 100 },
      workerScope: { type: String, enum: WORKER_SCOPES, default: 'all' }
    }
  },

  // Fallback rules when no eligible match is found or all candidates reject/timeout
  fallbackOnNoMatch: { type: String, enum: FALLBACK_ACTIONS, default: 'admin_queue' },
  fallbackOnAllRejected: { type: String, enum: FALLBACK_ACTIONS, default: 'admin_queue' },
  allowAutoCancelOnAdminTimeout: { type: Boolean, default: false },

  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
}, {
  timestamps: true
});

bookingAssignmentConfigSchema.index({ serviceId: 1 }, { unique: true, sparse: true });

const sanitizePriorityOrder = (order) => {
  const seen = new Set();
  const clean = [];
  if (Array.isArray(order)) {
    for (const key of order) {
      if (POOL_KEYS.includes(key) && !seen.has(key)) {
        seen.add(key);
        clean.push(key);
      }
    }
  }
  for (const key of POOL_KEYS) {
    if (!seen.has(key)) clean.push(key);
  }
  return clean;
};

/**
 * Normalize a BookingAssignmentConfig document (or fallback defaults) into a complete
 * deterministic dispatch policy object used by both the Admin UI and the orchestrator.
 */
bookingAssignmentConfigSchema.statics.normalizeConfig = function normalizeConfig(rawDoc) {
  const doc = rawDoc ? (typeof rawDoc.toObject === 'function' ? rawDoc.toObject() : rawDoc) : {};
  const legacyMode = doc.assignmentMode === 'broadcast' ? 'broadcast' : 'one_at_a_time';
  const rawPools = doc.pools || {};

  const ie = rawPools.independentEngineer || {};
  const vd = rawPools.vendor || {};
  const wk = rawPools.worker || {};

  const normalized = {
    _id: doc._id || null,
    serviceId: doc.serviceId || null,
    categoryId: doc.categoryId || null,
    label: doc.label || (doc.serviceId ? 'Service Dispatch Policy' : 'Global Booking Dispatch Policy'),
    isActive: doc.isActive !== false,
    initialRadiusKm: Math.max(1, Number(doc.initialRadiusKm) || 10),
    radiusStepKm: Math.max(1, Number(doc.radiusStepKm) || 15),
    maxRadiusKm: Math.max(Number(doc.initialRadiusKm) || 10, Number(doc.maxRadiusKm) || 50),
    workerResponseTimeoutSec: Math.max(5, Number(doc.workerResponseTimeoutSec) || 30),
    totalSearchTimeoutSec: Math.max(15, Number(doc.totalSearchTimeoutSec) || 180),
    maxWorkersPerRound: Math.max(1, Number(doc.maxWorkersPerRound) || 10),
    assignmentMode: doc.assignmentMode === 'broadcast' ? 'broadcast' : 'sequential',
    autoAssignEnabled: doc.autoAssignEnabled !== false,
    adminApprovalRequired: Boolean(doc.adminApprovalRequired),
    allowPerBookingOverride: doc.allowPerBookingOverride !== false,
    vendorApprovalRequired: Boolean(doc.vendorApprovalRequired),
    adminFallbackEnabled: doc.adminFallbackEnabled !== false,
    manualSelectionAllowed: doc.manualSelectionAllowed !== false,
    retryLimit: Math.max(1, Number(doc.retryLimit) || 3),
    priorityOrder: sanitizePriorityOrder(doc.priorityOrder),
    pools: {
      independentEngineer: {
        enabled: Boolean(ie.enabled),
        deliveryMode: DELIVERY_MODES.includes(ie.deliveryMode) ? ie.deliveryMode : 'one_at_a_time',
        responseTimeoutSec: Math.max(5, Number(ie.responseTimeoutSec) || Number(doc.workerResponseTimeoutSec) || 30),
        maxCandidates: Math.max(1, Number(ie.maxCandidates) || 5),
        strictServiceMatch: ie.strictServiceMatch !== false,
        matchLevel: MATCH_LEVELS.includes(ie.matchLevel) ? ie.matchLevel : 'sub_service',
        requireOnline: ie.requireOnline !== false,
        excludeBusy: ie.excludeBusy !== false,
        maxActiveJobs: Math.max(1, Number(ie.maxActiveJobs) || 3)
      },
      vendor: {
        enabled: Boolean(vd.enabled),
        deliveryMode: DELIVERY_MODES.includes(vd.deliveryMode) ? vd.deliveryMode : 'one_at_a_time',
        responseTimeoutSec: Math.max(5, Number(vd.responseTimeoutSec) || 45),
        maxCandidates: Math.max(1, Number(vd.maxCandidates) || 5),
        strictServiceMatch: vd.strictServiceMatch !== false,
        matchLevel: MATCH_LEVELS.includes(vd.matchLevel) ? vd.matchLevel : 'category',
        requireOnline: Boolean(vd.requireOnline),
        excludeBusy: Boolean(vd.excludeBusy),
        maxActiveJobs: Math.max(1, Number(vd.maxActiveJobs) || 10),
        requireAvailableVendorEngineer: vd.requireAvailableVendorEngineer !== false,
        vendorAssignmentFlow: VENDOR_FLOWS.includes(vd.vendorAssignmentFlow)
          ? vd.vendorAssignmentFlow
          : 'vendor_assigns_engineer'
      },
      worker: {
        enabled: wk.enabled !== undefined ? Boolean(wk.enabled) : true,
        deliveryMode: DELIVERY_MODES.includes(wk.deliveryMode) ? wk.deliveryMode : legacyMode,
        responseTimeoutSec: Math.max(5, Number(wk.responseTimeoutSec) || Number(doc.workerResponseTimeoutSec) || 30),
        maxCandidates: Math.max(1, Number(wk.maxCandidates) || Number(doc.maxWorkersPerRound) || 10),
        strictServiceMatch: wk.strictServiceMatch !== false,
        matchLevel: MATCH_LEVELS.includes(wk.matchLevel) ? wk.matchLevel : 'sub_service',
        workerScope: WORKER_SCOPES.includes(wk.workerScope) ? wk.workerScope : 'all',
        requireOnline: wk.requireOnline !== false,
        excludeBusy: wk.excludeBusy !== false,
        maxActiveJobs: Math.max(1, Number(wk.maxActiveJobs) || 3)
      }
    },
    fallbackOnNoMatch: FALLBACK_ACTIONS.includes(doc.fallbackOnNoMatch)
      ? doc.fallbackOnNoMatch
      : (doc.adminFallbackEnabled === false ? 'auto_cancel' : 'admin_queue'),
    fallbackOnAllRejected: FALLBACK_ACTIONS.includes(doc.fallbackOnAllRejected)
      ? doc.fallbackOnAllRejected
      : (doc.adminFallbackEnabled === false ? 'auto_cancel' : 'admin_queue'),
    allowAutoCancelOnAdminTimeout: Boolean(doc.allowAutoCancelOnAdminTimeout),
    updatedAt: doc.updatedAt || null
  };

  return normalized;
};

/**
 * Resolve the effective dispatch policy for a booking:
 * 1) Active per-service config for booking.serviceId
 * 2) Global default config (serviceId: null), creating it if missing
 */
bookingAssignmentConfigSchema.statics.getEffectiveConfig = async function getEffectiveConfig(serviceId = null) {
  if (serviceId) {
    const perService = await this.findOne({ serviceId, isActive: true }).lean();
    if (perService) {
      return this.normalizeConfig(perService);
    }
  }

  let globalCfg = await this.findOne({ serviceId: null }).lean();
  if (!globalCfg) {
    try {
      const created = await this.create({ serviceId: null });
      globalCfg = created.toObject();
    } catch (err) {
      // Concurrent first-boot creation race: re-fetch existing global doc
      globalCfg = await this.findOne({ serviceId: null }).lean();
    }
  }
  return this.normalizeConfig(globalCfg);
};

bookingAssignmentConfigSchema.statics.POOL_KEYS = POOL_KEYS;

module.exports = mongoose.model('BookingAssignmentConfig', bookingAssignmentConfigSchema);
