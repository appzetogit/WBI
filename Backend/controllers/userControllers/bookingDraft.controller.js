const BookingDraft = require('../../models/BookingDraft');
const Coupon = require('../../models/Coupon');
const OneTimeService = require('../../models/OneTimeService');
const ServicePackage = require('../../models/ServicePackage');
const Settings = require('../../models/Settings');

function getRequestUserId(req) {
  return req.user?.id || req.userId;
}

function assertDraftOwner(draft, req, res) {
  const userId = getRequestUserId(req);
  if (!userId || !draft?.userId || draft.userId.toString() !== String(userId)) {
    res.status(403).json({ success: false, message: 'Unauthorized access to this draft.' });
    return false;
  }
  return true;
}

// Quantities come from the client: anything but a whole number of 1 or more is 1
const MAX_QUANTITY = 20;

function toQuantity(quantities, id) {
  const raw = typeof quantities?.get === 'function' ? quantities.get(id.toString()) : 1;
  return Math.min(MAX_QUANTITY, Math.max(1, parseInt(raw, 10) || 1));
}

/**
 * Recalculate pricing for a draft dynamically
 */
const calculatePricing = async (draft) => {
  let packageTotal = 0;

  // Simulate pricing calculation dynamically
  if (draft.packageIds && draft.packageIds.length > 0) {
    const packageIds = draft.packageIds.map(p => p._id || p);
    
    // Find packages
    // Only active items of this very service are priced
    const draftServiceId = draft.serviceId?._id || draft.serviceId;
    const packages = await ServicePackage.find({ _id: { $in: packageIds }, serviceId: draftServiceId, isActive: true });
    packages.forEach(pkg => {
      const qty = toQuantity(draft.quantities, pkg._id);
      packageTotal += (pkg.price || 0) * qty;
    });

    // Find sub-services
    const OneTimeSubService = require('../../models/OneTimeSubService');
    const subServices = await OneTimeSubService.find({ _id: { $in: packageIds } });
    subServices.forEach(sub => {
      const qty = toQuantity(draft.quantities, sub._id);
      packageTotal += (sub.price || 0) * qty;
    });
  }

  // Same charges the service page shows (per-service pricing rule → Settings)
  const { resolveOneTimePricing } = require('../../services/oneTimePricing.service');
  const pricingCfg = await resolveOneTimePricing(draft.serviceId?._id || draft.serviceId);
  const visitCharge = pricingCfg.visitCharge;
  const platformFee = pricingCfg.platformFee;
  let surgeCharge = 0;
  let emergencyCharge = 0;
  let convenienceFee = 0;
  let discount = pricingCfg.discount;
  let couponDiscount = 0;

  const subtotal = packageTotal + visitCharge + platformFee + surgeCharge + emergencyCharge + convenienceFee;
  const gstRate = pricingCfg.gstPercent / 100;
  const gst = Math.round(subtotal * gstRate * 100) / 100;

  // Apply Coupon if valid
  if (draft.couponId) {
    const couponId = draft.couponId._id || draft.couponId;
    const coupon = await Coupon.findById(couponId);
    if (coupon && coupon.isActive && subtotal >= coupon.minOrderValue) {
      if (coupon.discountType === 'percentage') {
        couponDiscount = (subtotal * coupon.discountValue) / 100;
        if (coupon.maxDiscountAmount) {
          couponDiscount = Math.min(couponDiscount, coupon.maxDiscountAmount);
        }
      } else {
        couponDiscount = coupon.discountValue;
      }
    } else {
      // Coupon invalid, remove it
      draft.couponId = null;
    }
  }

  const finalAmount = (subtotal + gst) - discount - couponDiscount;

  return {
    packageTotal,
    visitCharge,
    platformFee,
    gst,
    discount,
    couponDiscount,
    surgeCharge,
    emergencyCharge,
    convenienceFee,
    finalAmount: Math.max(0, Math.round(finalAmount * 100) / 100),
    itemCount: draft.packageIds.length
  };
};

/**
 * Get the full review details for a Booking Draft
 */
exports.getReviewDraft = async (req, res) => {
  try {
    const { draftId } = req.params;

    const draft = await BookingDraft.findById(draftId)
      .populate('serviceId', 'name description icon')
      .populate('brandId', 'brandName icon')
      .populate('issueIds', 'title')
      .populate('couponId', 'code discountType discountValue');

    if (!draft) {
      return res.status(404).json({ success: false, message: 'Draft not found' });
    }
    if (!assertDraftOwner(draft, req, res)) return;

    // Query populated packages and sub-services manually
    const rawDraft = await BookingDraft.findById(draftId).lean();
    const rawPackageIds = rawDraft.packageIds || [];

    const packages = await ServicePackage.find({ _id: { $in: rawPackageIds } }).select('name price').lean();
    const OneTimeSubService = require('../../models/OneTimeSubService');
    const subServices = await OneTimeSubService.find({ _id: { $in: rawPackageIds } }).select('name price').lean();

    const populatedItems = [
      ...packages.map(p => ({ _id: p._id, name: p.name, price: p.price })),
      ...subServices.map(s => ({ _id: s._id, name: s.name, price: s.price }))
    ];

    // Ensure pricing is up to date before returning
    const pricing = await calculatePricing(draft);
    draft.priceSnapshot = pricing;
    await draft.save();

    const draftObj = draft.toObject();
    draftObj.packageIds = populatedItems.map(item => ({ ...item, quantity: toQuantity(draft.quantities, item._id) }));

    // Do not invent vendor data — client shows searching / unassigned state
    if (!draftObj.vendorInfo?.vendorId) {
      draftObj.vendorInfo = null;
    }

    res.status(200).json({
      success: true,
      data: draftObj
    });
  } catch (error) {
    console.error('Error fetching review draft:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Update the Draft (instructions, notes, etc.)
 */
exports.updateDraft = async (req, res) => {
  try {
    const { draftId } = req.params;
    const { specialInstructions, customerPhotos, gatePassInfo, parkingInfo, societyRules, petInfo, couponId } = req.body;

    const draft = await BookingDraft.findById(draftId);
    if (!draft) {
      return res.status(404).json({ success: false, message: 'Draft not found' });
    }
    if (!assertDraftOwner(draft, req, res)) return;

    if (specialInstructions !== undefined) draft.specialInstructions = specialInstructions;
    if (Array.isArray(customerPhotos)) {
      draft.customerPhotos = customerPhotos.filter(url => typeof url === 'string' && url.startsWith('https://')).slice(0, 5);
    }
    if (gatePassInfo !== undefined) draft.gatePassInfo = gatePassInfo;
    if (parkingInfo !== undefined) draft.parkingInfo = parkingInfo;
    if (societyRules !== undefined) draft.societyRules = societyRules;
    if (petInfo !== undefined) draft.petInfo = petInfo;
    if (couponId !== undefined) draft.couponId = couponId;

    // Recalculate if coupon changed
    const pricing = await calculatePricing(draft);
    draft.priceSnapshot = pricing;

    await draft.save();

    res.status(200).json({ success: true, data: draft });
  } catch (error) {
    console.error('Error updating draft:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

const parseSlotTimes = (dateObj, timeSlotStr) => {
  if (!timeSlotStr) return { start: null, end: null };
  const parts = timeSlotStr.split(' - ');
  const startStr = parts[0];
  const endStr = parts[1] || parts[0];

  const parseSingleTime = (timeStr) => {
    const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
    let hours = 9;
    let minutes = 0;
    if (match) {
      hours = parseInt(match[1]);
      minutes = parseInt(match[2]);
      const ampm = match[3].toUpperCase();
      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;
    } else {
      const simple = timeStr.match(/(\d+):(\d+)/);
      if (simple) {
        hours = parseInt(simple[1]);
        minutes = parseInt(simple[2]);
      }
    }
    const d = new Date(dateObj);
    d.setHours(hours, minutes, 0, 0);
    return d;
  };

  return {
    start: parseSingleTime(startStr),
    end: parseSingleTime(endStr)
  };
};

/**
 * Confirm and Prepare Booking
 */
exports.confirmReview = async (req, res) => {
  try {
    const { draftId } = req.body;
    const userId = getRequestUserId(req);

    const draft = await BookingDraft.findById(draftId).populate('serviceId');
    if (!draft) {
      return res.status(404).json({ success: false, message: 'Draft not found' });
    }
    if (!assertDraftOwner(draft, req, res)) return;

    if (draft.status === 'converted') {
      if (draft.convertedBookingId) {
        return res.status(200).json({
          success: true,
          bookingId: draft.convertedBookingId,
          message: 'Booking already confirmed.'
        });
      }
      return res.status(400).json({
        success: false,
        message: 'Booking already confirmed for this draft. Please check your bookings page.'
      });
    }

    // Validation
    if (!draft.address) {
      return res.status(400).json({ success: false, message: 'Address is required' });
    }
    if (!draft.scheduledDate || !draft.scheduledTime) {
      return res.status(400).json({ success: false, message: 'Schedule is required' });
    }

    // Create the actual Booking document
    const Booking = require('../../models/Booking');
    const pricing = await calculatePricing(draft);
    if (!(pricing.packageTotal > 0)) {
      return res.status(400).json({
        success: false,
        message: 'The services in your cart are no longer available. Please choose your services again.'
      });
    }

    const isScheduled = draft.bookingType === 'scheduled';
    let scheduledStartAt = null;
    let scheduledEndAt = null;

    if (isScheduled && draft.scheduledDate && draft.scheduledTime) {
      try {
        const parsed = parseSlotTimes(draft.scheduledDate, draft.scheduledTime);
        scheduledStartAt = parsed.start;
        scheduledEndAt = parsed.end;
      } catch (err) {
        console.error('Error parsing scheduled slot times:', err);
      }
    }

    // Calculate splits
    const Category = require('../../models/Category');
    const ServiceCategory = require('../../models/ServiceCategory');
    let categoryName = draft.serviceId.category || draft.serviceId.name || 'One-Time';
    if (draft.serviceId.categoryId) {
      const serviceCategory = await ServiceCategory.findById(draft.serviceId.categoryId).select('name').lean();
      if (serviceCategory?.name) categoryName = serviceCategory.name;
    }
    const category = await Category.findOne({ title: categoryName });
    const commissionPercent = category?.commissionPercent || 20;
    const workerCommission = pricing.packageTotal * (commissionPercent / 100);
    const workerPayout = pricing.packageTotal - workerCommission;
    const platformEarning = workerCommission + (pricing.platformFee ?? 0) + (pricing.visitCharge ?? 0);

    // Create Razorpay order before persisting booking (fail closed — never invent order_ ids)
    const razorpayService = require('../../services/razorpayService');
    const orderResult = await razorpayService.createOrder(
      pricing.finalAmount,
      'INR',
      `draft_${draftId}`,
      {
        draftId: String(draftId),
        userId: String(userId),
        purpose: 'booking_confirm'
      }
    );

    if (!orderResult.success || !orderResult.orderId) {
      console.error('[Razorpay] Order creation failed in confirmation:', orderResult.error);
      return res.status(502).json({
        success: false,
        message: 'Unable to create payment order. Please try again.'
      });
    }

    const rawLat = draft.address.lat ?? draft.address.latitude ?? draft.address.location?.lat;
    const rawLng = draft.address.lng ?? draft.address.longitude ?? draft.address.location?.lng;
    let bookingLat = parseFloat(rawLat);
    let bookingLng = parseFloat(rawLng);
    if (!Number.isFinite(bookingLat) || !Number.isFinite(bookingLng)) {
      try {
        const { geocodeAddress } = require('../../services/locationService');
        const fullAddress = [draft.address.addressLine1, draft.address.city, draft.address.state, draft.address.pincode]
          .filter(Boolean)
          .join(', ');
        if (fullAddress) {
          const geo = await geocodeAddress(fullAddress);
          if (geo?.lat && geo?.lng) {
            bookingLat = geo.lat;
            bookingLng = geo.lng;
          }
        }
      } catch (geoErr) {
        console.warn('[confirmReview] Geocode fallback failed:', geoErr.message);
      }
    }

    // What was ordered and the customer's note, for whoever takes the job
    const rawDraft = await BookingDraft.findById(draftId).lean();
    const ids = rawDraft.packageIds || [];
    const OneTimeSubService = require('../../models/OneTimeSubService');
    const items = [
      ...await ServicePackage.find({ _id: { $in: ids } }).select('name').lean(),
      ...await OneTimeSubService.find({ _id: { $in: ids } }).select('name').lean()
    ].map(item => {
      const quantity = toQuantity(draft.quantities, item._id);
      return quantity > 1 ? `${item.name} × ${quantity}` : item.name;
    });
    const description = [items.join(', '), draft.specialInstructions && `Note: ${draft.specialInstructions}`]
      .filter(Boolean)
      .join('. ');

    const booking = new Booking({
      userId: draft.userId,
      description,
      customerPhotos: draft.customerPhotos,
      sourceBannerId: draft.sourceBannerId || null,
      serviceId: draft.serviceId._id,
      serviceName: draft.serviceId.name || 'Service',
      serviceCategory: categoryName,
      brandName: draft.brandId ? 'Selected Brand' : null,
      basePrice: pricing.packageTotal,
      finalAmount: pricing.finalAmount,
      address: {
        type: draft.address.type || 'home',
        addressLine1: draft.address.addressLine1 || draft.address.address || draft.address.line1 || 'No address line 1',
        addressLine2: draft.address.addressLine2 || '',
        city: draft.address.city || 'Unknown',
        state: draft.address.state || 'Unknown',
        pincode: draft.address.pincode || '000000',
        lat: Number.isFinite(bookingLat) ? bookingLat : null,
        lng: Number.isFinite(bookingLng) ? bookingLng : null
      },
      scheduledDate: draft.scheduledDate,
      scheduledTime: draft.scheduledTime,
      timeSlot: draft.timeSlot || { start: draft.scheduledTime, end: 'TBD' },
      scheduledStartAt,
      scheduledEndAt,
      bookingType: draft.bookingType || 'scheduled',
      status: isScheduled ? 'scheduled' : 'pending',
      paymentStatus: 'pending',
      paymentMethod: 'razorpay',
      razorpayOrderId: orderResult.orderId,
      subTotal: pricing.packageTotal,
      platformFee: pricing.platformFee ?? 0,
      workerPayout: workerPayout,
      platformEarning: platformEarning,
      workerCommissionRate: commissionPercent,
      totalAmount: pricing.finalAmount,
      visitingCharges: pricing.visitCharge ?? 0,
      tax: pricing.gst,
      userPayableAmount: pricing.finalAmount
    });

    await booking.save();

    // Convert draft status and link booking for idempotent re-confirm
    draft.status = 'converted';
    draft.convertedBookingId = booking._id;
    await draft.save();

    // Trigger Socket.io real-time events for dynamic UI sync
    try {
      const io = require('../../sockets').getIO();
      if (io) {
        if (isScheduled) {
          io.to(`user_${booking.userId}`).emit('booking:scheduledCreated', {
            bookingId: booking._id,
            bookingNumber: booking.bookingNumber,
            scheduledDate: booking.scheduledDate,
            scheduledTime: booking.scheduledTime
          });
          io.to('admin:wbi').emit('admin:bookingUpdated', {
            bookingId: booking._id,
            status: 'scheduled'
          });
        }
      }
    } catch (sockErr) {
      console.warn('Socket emit error on booking confirm:', sockErr.message);
    }

    if (isScheduled) {
      return res.status(200).json({
        success: true,
        bookingId: booking._id,
        message: 'Your booking has been scheduled successfully.'
      });
    }

    // Instant one-time bookings: start matching immediately so the searching
    // screen can receive workers. Never fail the booking before search runs.
    booking.status = 'searching_worker';
    booking.bookingType = draft.bookingType || 'instant';
    await booking.save();

    const matcher = require('../../services/matchingService');
    matcher.startMatching(booking._id).catch((err) => {
      console.error('[MatchingService Error] Failed to start matching after confirm:', err);
    });

    res.status(200).json({
      success: true,
      bookingId: booking._id,
      message: 'Booking created. Searching for technicians...'
    });
  } catch (error) {
    console.error('Error confirming review:', error);
    res.status(500).json({ success: false, message: 'Server error: ' + error.message });
  }
};

/**
 * Short-polling live-check
 */
exports.liveCheck = async (req, res) => {
  try {
    const { draftId } = req.params;
    const draft = await BookingDraft.findById(draftId).select('userId status').lean();
    if (!draft) {
      return res.status(404).json({ success: false, message: 'Draft not found' });
    }
    if (!assertDraftOwner(draft, req, res)) return;

    res.status(200).json({
      success: true,
      data: {
         slotAvailable: true,
         workerAvailable: true,
         pricingChanged: false,
         timestamp: Date.now()
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
