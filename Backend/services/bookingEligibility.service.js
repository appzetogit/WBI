const Booking = require('../models/Booking');
const Engineer = require('../models/Engineer');
const Vendor = require('../models/Vendor');
const Worker = require('../models/Worker');
const SubService = require('../models/SubService');
const ActiveWorkerSession = require('../models/ActiveWorkerSession');
const { calculateDistance } = require('./locationService');
const {
  buildServiceMatchContext,
  workerMatchesService,
  getWorkerCoords,
  getBookingCoords,
  isValidCoord,
  isWorkerOnline
} = require('./workerEligibility');

const ACTIVE_BOOKING_STATUSES = [
  'worker_assigned',
  'assigned',
  'accepted',
  'confirmed',
  'journey_started',
  'arrived',
  'visited',
  'service_started',
  'in_progress'
];

const toId = (value) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (value._id) return value._id.toString();
  return value.toString();
};

const normalizeName = (value) => String(value || '').toLowerCase().trim();

const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const wordMatch = (haystack, needle) => {
  if (haystack === needle) return true;
  if (needle.length < 3) return false;
  return new RegExp(`(^|[^a-z0-9])${escapeRegex(needle)}([^a-z0-9]|$)`).test(haystack);
};

const namesOverlap = (setA, setB) => {
  for (const a of setA) {
    if (!a) continue;
    for (const b of setB) {
      if (!b) continue;
      if (wordMatch(a, b) || wordMatch(b, a)) return true;
    }
  }
  return false;
};

/**
 * Extend base service context with sub-service details so strict sub_service vs category
 * matching works accurately across Independent Engineers, Vendors, and Workers.
 */
const buildBookingServiceContext = async (booking) => {
  const base = await buildServiceMatchContext(booking);
  const subServiceIds = new Set();
  const subServiceNames = new Set();

  const rawSubId = toId(booking.subServiceId);
  if (rawSubId) {
    subServiceIds.add(rawSubId);
    const subDoc = booking.subServiceId?.name
      ? booking.subServiceId
      : await SubService.findById(rawSubId).select('name slug').lean();
    if (subDoc?.name) subServiceNames.add(normalizeName(subDoc.name));
    if (subDoc?.slug) subServiceNames.add(normalizeName(subDoc.slug.replace(/-/g, ' ')));
  }

  if (booking.serviceName) subServiceNames.add(normalizeName(booking.serviceName));

  return {
    ...base,
    subServiceIds,
    subServiceNames
  };
};

const getEntityCoords = (entity) => {
  const geoLng = entity.geoLocation?.coordinates?.[0] ?? entity.location?.coordinates?.[0];
  const geoLat = entity.geoLocation?.coordinates?.[1] ?? entity.location?.coordinates?.[1];
  if (isValidCoord(geoLat, geoLng)) {
    return { lat: Number(geoLat), lng: Number(geoLng), source: 'geo' };
  }
  const lat = entity.location?.lat ?? entity.address?.lat ?? entity.address?.latitude;
  const lng = entity.location?.lng ?? entity.address?.lng ?? entity.address?.longitude;
  if (isValidCoord(lat, lng)) {
    return { lat: Number(lat), lng: Number(lng), source: 'address' };
  }
  return null;
};

const isEntityWithinRadius = (entity, center, bookingCity, radiusKm, cityList = [], customRadiusCap = null) => {
  const effectiveRadius = Number.isFinite(customRadiusCap) && customRadiusCap > 0
    ? Math.min(radiusKm, customRadiusCap)
    : radiusKm;
  const coords = getEntityCoords(entity);
  if (center && coords) {
    const distance = calculateDistance(center, coords);
    if (distance <= effectiveRadius) {
      return { withinRange: true, distance: Number(distance.toFixed(2)), effectiveRadius };
    }
    return { withinRange: false, distance: Number(distance.toFixed(2)), effectiveRadius };
  }

  if (bookingCity && bookingCity !== 'unknown') {
    const entityCities = [
      entity.address?.city,
      ...(Array.isArray(cityList) ? cityList : [])
    ].map(normalizeName).filter(Boolean);
    if (entityCities.includes(bookingCity)) {
      return { withinRange: true, distance: effectiveRadius, effectiveRadius };
    }
  }

  if (!center) {
    return { withinRange: true, distance: effectiveRadius, effectiveRadius };
  }

  return { withinRange: false, distance: null, effectiveRadius };
};

const countActiveBookingsByField = async (field, ids) => {
  const counts = new Map();
  if (!ids.length) return counts;
  const rows = await Booking.aggregate([
    { $match: { [field]: { $in: ids }, status: { $in: ACTIVE_BOOKING_STATUSES } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } }
  ]);
  rows.forEach((r) => counts.set(String(r._id), r.count));
  return counts;
};

const engineerMatchesService = (engineer, context, poolConfig) => {
  if (!poolConfig.strictServiceMatch) return true;

  const engSubIds = new Set((engineer.subServices || []).map((s) => toId(s.subServiceId)).filter(Boolean));
  const engSubNames = new Set((engineer.subServices || []).map((s) => normalizeName(s.name)).filter(Boolean));

  const engCategoryNames = new Set();
  if (engineer.primaryCategory) engCategoryNames.add(normalizeName(engineer.primaryCategory));
  if (engineer.primarySkill) engCategoryNames.add(normalizeName(engineer.primarySkill));
  (engineer.serviceCategories || []).forEach((c) => {
    const v = normalizeName(c);
    if (v) engCategoryNames.add(v);
  });
  (engineer.secondarySkills || []).forEach((s) => {
    const v = normalizeName(s);
    if (v) engCategoryNames.add(v);
  });

  if (poolConfig.matchLevel === 'sub_service' && context.subServiceIds.size > 0) {
    for (const id of engSubIds) {
      if (context.subServiceIds.has(id)) return true;
    }
    if (namesOverlap(engSubNames, context.subServiceNames)) return true;
    // Also check if engineer registered the exact service/category name when subServiceIds aren't populated
    if (namesOverlap(engCategoryNames, context.subServiceNames)) return true;
    return false;
  }

  // Category-level match
  if (context.names.size === 0 && context.subServiceNames.size === 0) {
    return engSubIds.size > 0 || engCategoryNames.size > 0;
  }
  const allBookingNames = new Set([...context.names, ...context.subServiceNames]);
  const allEngNames = new Set([...engSubNames, ...engCategoryNames]);
  if (namesOverlap(allEngNames, allBookingNames)) return true;

  for (const id of engSubIds) {
    if (context.subServiceIds.has(id) || context.relatedServiceIds.has(id)) return true;
  }
  return false;
};

const vendorMatchesService = (vendor, context, poolConfig) => {
  if (!poolConfig.strictServiceMatch) return true;

  const vendorSubIds = new Set((vendor.subServiceIds || []).map(toId).filter(Boolean));
  const vendorNames = new Set();
  [...(vendor.service || []), ...(vendor.categories || []), ...(vendor.skills || [])].forEach((s) => {
    const v = normalizeName(s);
    if (v) vendorNames.add(v);
  });
  (vendor.approvedServices || []).forEach((as) => {
    if (as.status && as.status !== 'active') return;
    if (as.categoryName) vendorNames.add(normalizeName(as.categoryName));
    if (as.categoryCode) vendorNames.add(normalizeName(as.categoryCode.replace(/_/g, ' ')));
    (as.subServices || []).forEach((sub) => vendorNames.add(normalizeName(sub)));
  });

  if (poolConfig.matchLevel === 'sub_service' && context.subServiceIds.size > 0) {
    for (const id of vendorSubIds) {
      if (context.subServiceIds.has(id)) return true;
    }
    if (namesOverlap(vendorNames, context.subServiceNames)) return true;
    return false;
  }

  if (context.names.size === 0 && context.subServiceNames.size === 0) {
    return vendorSubIds.size > 0 || vendorNames.size > 0;
  }
  const allBookingNames = new Set([...context.names, ...context.subServiceNames]);
  if (namesOverlap(vendorNames, allBookingNames)) return true;
  for (const id of vendorSubIds) {
    if (context.subServiceIds.has(id) || context.relatedServiceIds.has(id)) return true;
  }
  return false;
};

/**
 * Find eligible Independent Engineers (freelancers not attached to any vendor)
 * or Vendor Engineers when vendorAssignmentFlow === 'direct_to_vendor_engineer'.
 */
const findEligibleEngineers = async (booking, poolConfig, radiusKm, excludeIds = [], { engineerType = 'freelancer' } = {}) => {
  const center = getBookingCoords(booking);
  const bookingCity = normalizeName(booking.address?.city);
  const context = await buildBookingServiceContext(booking);
  const excludeSet = new Set(excludeIds.map(toId));

  const query = {
    isActive: { $ne: false },
    approvalStatus: 'approved',
    engineerType
  };
  if (engineerType === 'freelancer') {
    query.$or = [{ vendorId: null }, { vendorId: { $exists: false } }];
  } else {
    query.vendorId = { $ne: null };
    query.vendorApprovalStatus = 'approved';
  }

  const candidates = await Engineer.find(query)
    .select('name phone profilePhoto rating completedJobs status isActive approvalStatus engineerType vendorId location geoLocation address workLocations serviceCategories subServices primaryCategory primarySkill secondarySkills')
    .lean();

  const activeCounts = poolConfig.excludeBusy
    ? await countActiveBookingsByField('engineerId', candidates.map((c) => c._id))
    : new Map();

  const eligible = [];
  for (const eng of candidates) {
    const eid = toId(eng._id);
    if (excludeSet.has(eid)) continue;

    if (poolConfig.requireOnline) {
      const st = normalizeName(eng.status);
      if (st === 'offline' || st === 'inactive' || st === 'suspended' || st === 'busy' || st === 'on_job') continue;
    }

    if (poolConfig.excludeBusy) {
      const activeCount = activeCounts.get(eid) || 0;
      if (activeCount >= (poolConfig.maxActiveJobs || 3)) continue;
    }

    if (!engineerMatchesService(eng, context, poolConfig)) continue;

    const useDefaultRadius = eng.workLocations?.useDefaultRadius !== false;
    const customRadiusCap = !useDefaultRadius && Number(eng.workLocations?.serviceRadius) > 0
      ? Number(eng.workLocations.serviceRadius)
      : null;

    const rangeCheck = isEntityWithinRadius(
      eng,
      center,
      bookingCity,
      radiusKm,
      eng.workLocations?.availableCities || [],
      customRadiusCap
    );
    if (!rangeCheck.withinRange) continue;

    eligible.push({
      ...eng,
      targetRole: 'engineer',
      distance: rangeCheck.distance ?? radiusKm,
      radiusInfo: {
        useDefaultRadius,
        effectiveRadiusKm: rangeCheck.effectiveRadius,
        customRadiusKm: customRadiusCap
      }
    });
  }

  eligible.sort((a, b) => (a.distance || 0) - (b.distance || 0) || (b.rating || 0) - (a.rating || 0));
  return eligible;
};

/**
 * Find eligible Vendors for a booking, optionally requiring at least 1 approved available
 * vendor_engineer under that vendor.
 */
const findEligibleVendors = async (booking, poolConfig, radiusKm, excludeIds = []) => {
  const center = getBookingCoords(booking);
  const bookingCity = normalizeName(booking.address?.city);
  const context = await buildBookingServiceContext(booking);
  const excludeSet = new Set(excludeIds.map(toId));

  const candidates = await Vendor.find({
    isActive: { $ne: false },
    approvalStatus: 'approved'
  })
    .select('name businessName phone profilePhoto rating overallRating isOnline availability location geoLocation address operatingCities operationalCities workingCities serviceRadiusKm settings.useDefaultRadius settings.serviceRange approvedServices subServiceIds service categories skills')
    .lean();

  let vendorIdsWithEngineers = null;
  if (poolConfig.requireAvailableVendorEngineer !== false) {
    const engVendors = await Engineer.distinct('vendorId', {
      vendorId: { $ne: null },
      engineerType: 'vendor_engineer',
      vendorApprovalStatus: 'approved',
      approvalStatus: 'approved',
      isActive: { $ne: false }
    });
    vendorIdsWithEngineers = new Set(engVendors.map(toId));
  }

  const activeCounts = poolConfig.excludeBusy
    ? await countActiveBookingsByField('vendorId', candidates.map((c) => c._id))
    : new Map();

  const eligible = [];
  for (const vendor of candidates) {
    const vid = toId(vendor._id);
    if (excludeSet.has(vid)) continue;

    if (vendorIdsWithEngineers && !vendorIdsWithEngineers.has(vid)) continue;

    if (poolConfig.requireOnline) {
      const avail = String(vendor.availability || '').toUpperCase();
      if (!vendor.isOnline || avail === 'OFFLINE') continue;
    }

    if (poolConfig.excludeBusy) {
      const activeCount = activeCounts.get(vid) || 0;
      if (activeCount >= (poolConfig.maxActiveJobs || 10)) continue;
    }

    if (!vendorMatchesService(vendor, context, poolConfig)) continue;

    const useDefaultRadius = vendor.settings?.useDefaultRadius !== false;
    const rawCustom = Number(vendor.settings?.serviceRange || vendor.serviceRadiusKm);
    const customRadiusCap = !useDefaultRadius && Number.isFinite(rawCustom) && rawCustom > 0 ? rawCustom : null;

    const cityList = [
      ...(vendor.operatingCities || []),
      ...(vendor.operationalCities || []),
      ...(vendor.workingCities || [])
    ];
    const rangeCheck = isEntityWithinRadius(vendor, center, bookingCity, radiusKm, cityList, customRadiusCap);
    if (!rangeCheck.withinRange) continue;

    eligible.push({
      ...vendor,
      name: vendor.businessName || vendor.name,
      targetRole: 'vendor',
      distance: rangeCheck.distance ?? radiusKm,
      radiusInfo: {
        useDefaultRadius,
        effectiveRadiusKm: rangeCheck.effectiveRadius,
        customRadiusKm: customRadiusCap
      }
    });
  }

  eligible.sort((a, b) => (a.distance || 0) - (b.distance || 0) || (b.rating || b.overallRating || 0) - (a.rating || a.overallRating || 0));
  return eligible;
};

/**
 * Find eligible Field Workers respecting strictServiceMatch, workerScope, online & busy flags.
 */
const findEligibleWorkersForBooking = async (booking, poolConfig, radiusKm, excludeIds = []) => {
  const center = getBookingCoords(booking);
  const bookingCity = normalizeName(booking.address?.city);
  const context = await buildBookingServiceContext(booking);
  const excludeSet = new Set(excludeIds.map(toId));

  const sessions = await ActiveWorkerSession.find({ isOnline: true }).select('workerId').lean();
  const onlineSessionIds = new Set(sessions.map((s) => toId(s.workerId)));

  const query = {
    isActive: { $ne: false },
    approvalStatus: 'approved'
  };
  if (poolConfig.workerScope === 'independent_only') {
    query.$or = [{ vendorId: null }, { vendorId: { $exists: false } }];
  } else if (poolConfig.workerScope === 'vendor_linked_only') {
    query.vendorId = { $ne: null };
  }

  const candidates = await Worker.find(query)
    .select('name firstName lastName profilePhoto rating completedJobs status isActive approvalStatus location address workLocations serviceCategories serviceCategoryRefs workerServices approvedOneTimeServices subServices secondarySkills skills vendorId')
    .lean();

  const activeCounts = poolConfig.excludeBusy
    ? await countActiveBookingsByField('workerId', candidates.map((c) => c._id))
    : new Map();

  const eligible = [];
  for (const worker of candidates) {
    const wid = toId(worker._id);
    if (excludeSet.has(wid)) continue;

    if (poolConfig.requireOnline && !isWorkerOnline(worker, onlineSessionIds)) continue;

    if (poolConfig.excludeBusy) {
      const activeCount = activeCounts.get(wid) || 0;
      if (activeCount >= (poolConfig.maxActiveJobs || 3)) continue;
    }

    if (poolConfig.strictServiceMatch) {
      if (poolConfig.matchLevel === 'sub_service' && context.subServiceIds.size > 0) {
        const subIds = new Set((worker.subServices || []).map((s) => toId(s.subServiceId)).filter(Boolean));
        const subNames = new Set((worker.subServices || []).map((s) => normalizeName(s.name)).filter(Boolean));
        const hasSubList = subIds.size > 0 || subNames.size > 0;
        const directSubMatch = [...subIds].some((id) => context.subServiceIds.has(id)) || namesOverlap(subNames, context.subServiceNames);
        if (hasSubList) {
          if (!directSubMatch) continue;
        } else if (!workerMatchesService(worker, context)) {
          continue;
        }
      } else if (!workerMatchesService(worker, context)) {
        continue;
      }
    }

    const coords = getWorkerCoords(worker);
    const useDefaultRadius = worker.workLocations?.useDefaultRadius !== false;
    const workerCustomRange = Number(worker.workLocations?.serviceRadius);
    const hasCustomCap = !useDefaultRadius && Number.isFinite(workerCustomRange) && workerCustomRange > 0;
    const effectiveMax = hasCustomCap ? Math.min(radiusKm, workerCustomRange) : radiusKm;

    let distance = null;
    let withinRange = false;
    if (center && coords) {
      distance = calculateDistance(center, coords);
      withinRange = distance <= effectiveMax;
    } else if (bookingCity && bookingCity !== 'unknown' && normalizeName(worker.address?.city) === bookingCity) {
      distance = effectiveMax;
      withinRange = true;
    } else if (!center) {
      distance = effectiveMax;
      withinRange = true;
    }
    if (!withinRange) continue;

    eligible.push({
      ...worker,
      targetRole: 'worker',
      distance: distance != null ? Number(distance.toFixed(2)) : effectiveMax,
      radiusInfo: {
        useDefaultRadius,
        effectiveRadiusKm: effectiveMax,
        customRadiusKm: hasCustomCap ? workerCustomRange : null
      }
    });
  }

  eligible.sort((a, b) => (a.distance || 0) - (b.distance || 0) || (b.rating || 0) - (a.rating || 0));
  return eligible;
};

/**
 * Unified entry point for finding candidates for a specific poolType.
 */
const findEligibleForPool = async (booking, poolType, poolConfig, radiusKm, excludeIds = []) => {
  if (poolType === 'independentEngineer') {
    return findEligibleEngineers(booking, poolConfig, radiusKm, excludeIds, { engineerType: 'freelancer' });
  }
  if (poolType === 'vendor') {
    if (poolConfig.vendorAssignmentFlow === 'direct_to_vendor_engineer') {
      return findEligibleEngineers(booking, poolConfig, radiusKm, excludeIds, { engineerType: 'vendor_engineer' });
    }
    return findEligibleVendors(booking, poolConfig, radiusKm, excludeIds);
  }
  if (poolType === 'worker') {
    return findEligibleWorkersForBooking(booking, poolConfig, radiusKm, excludeIds);
  }
  return [];
};

module.exports = {
  ACTIVE_BOOKING_STATUSES,
  buildBookingServiceContext,
  findEligibleEngineers,
  findEligibleVendors,
  findEligibleWorkersForBooking,
  findEligibleForPool
};
