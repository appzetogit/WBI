const mongoose = require('mongoose');
const { BOOKING_STATUS, PAYMENT_STATUS } = require('../utils/constants');

/**
 * Booking Model
 * Represents service bookings made by users
 * Organized by logical sections for better maintainability
 */
const bookingSchema = new mongoose.Schema({
  // The banner whose tap led to this booking, if any
  sourceBannerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Banner',
    default: null
  },
  // ==========================================
  // 1. IDENTIFIERS
  // ==========================================
  bookingNumber: {
    type: String,
    unique: true,
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User is required'],
    index: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    required: false,
    index: true
  },
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Worker',
    default: null,
    index: true
  },
  engineerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Engineer',
    default: null,
    index: true
  },
  assignedRole: {
    type: String,
    enum: ['worker', 'engineer', 'vendor', null],
    default: null
  },
  notifiedVendors: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor'
  }],
  notifiedWorkers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Worker'
  }],
  notifiedEngineers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Engineer'
  }],
  dispatchStopReason: {
    type: String,
    default: null
  },
  currentOffer: {
    offerId: { type: String, default: null },
    poolType: { type: String, enum: ['independentEngineer', 'vendor', 'worker', null], default: null },
    targetRole: { type: String, enum: ['engineer', 'vendor', 'worker', null], default: null },
    targetIds: [{ type: mongoose.Schema.Types.ObjectId }],
    deliveryMode: { type: String, enum: ['one_at_a_time', 'broadcast', null], default: null },
    tierIndex: { type: Number, default: 0 },
    round: { type: Number, default: 1 },
    radiusKm: { type: Number, default: null },
    sentAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    isSpecificTarget: { type: Boolean, default: false },
    overridePolicy: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  dispatchLock: {
    isLocked: { type: Boolean, default: false },
    lockedByRole: { type: String, default: null },
    lockedById: { type: mongoose.Schema.Types.ObjectId, default: null },
    lockedAt: { type: Date, default: null }
  },

  // ==========================================
  // WAVE-BASED ALERTING
  // ==========================================
  potentialVendors: [{
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor' },
    distance: { type: Number } // in km
  }],
  potentialWorkers: [{
    workerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Worker' },
    distance: { type: Number } // in km
  }],
  currentWave: {
    type: Number,
    default: 1
  },
  waveStartedAt: {
    type: Date,
    default: null
  },
  expiresAt: {
    type: Date,
    default: null
  },

  // ==========================================
  // 1.5 URGENCY & AUTO-ASSIGN SYSTEM
  // ==========================================
  urgencyLevel: {
    type: String,
    enum: ['normal', 'urgent', 'emergency'],
    default: 'normal',
    index: true
  },
  adminApprovalStatus: {
    type: String,
    enum: ['pending', 'approved', 'auto_assigned', 'bypassed', 'auto_assign_failed'],
    default: 'pending',
    index: true
  },
  urgencyTimerStartedAt: {
    type: Date,
    default: Date.now
  },
  adminLog: [{
    action: { type: String },
    reason: { type: String },
    timestamp: { type: Date, default: Date.now }
  }],

  // ==========================================
  // 2. SERVICE INFORMATION
  // ==========================================
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Service',
    required: [true, 'Service is required'],
    index: true
  },
  subServiceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SubService',
    default: null,
    index: true
  },
  categoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Category',
    required: false,
    index: true
  },
  serviceName: {
    type: String,
    required: true
  },
  serviceCategory: {
    type: String,
    required: [true, 'Service category is required']
  },
  // Visual Identity (For easier UI access)
  categoryIcon: { type: String, default: null }, // URL to category icon
  brandName: { type: String, default: null },    // e.g. "LG", "Samsung"
  brandIcon: { type: String, default: null },    // URL to brand logo
  description: {
    type: String,
    trim: true
  },
  serviceImages: [{
    type: String
  }],
  // Booked Items (Brand > Card snapshot)
  bookedItems: [{
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'UserService' },
    brandName: { type: String, default: '' },
    brandIcon: { type: String, default: null },
    serviceName: { type: String, default: '' },
    card: {
      title: { type: String },
      subtitle: { type: String },
      price: { type: Number, default: 0 },
      originalPrice: { type: Number },
      duration: { type: String },
      description: { type: String },
      imageUrl: { type: String },
      features: [{ type: String }]
    },
    quantity: { type: Number, default: 1 }
  }],

  // ==========================================
  // 3. PRICING & BILLING
  // ==========================================
  basePrice: {
    type: Number,
    required: [true, 'Base price is required'],
    min: 0
  },
  discount: {
    type: Number,
    default: 0,
    min: 0
  },
  tax: {
    type: Number,
    default: 0,
    min: 0
  },
  visitingCharges: {
    type: Number,
    default: 0,
    min: 0
  },
  penalty: {
    type: Number,
    default: 0,
    min: 0
  },
  extraCharges: [{
    name: { type: String, required: true },
    quantity: { type: Number, default: 1 },
    price: { type: Number, required: true },
    total: { type: Number, required: true }
  }],
  extraChargesTotal: {
    type: Number,
    default: 0
  },
  // Total Value of the Booking (set after bill generation)
  finalAmount: {
    type: Number,
    required: [true, 'Final amount is required'],
    min: 0
  },
  // Amount specifically payable by the user (might differ from finalAmount in plan cases)
  userPayableAmount: {
    type: Number,
    default: 0
  },
  // Reference to VendorBill (single source of truth for earnings/commission)
  vendorBillId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'VendorBill',
    default: null
  },
  subTotal: {
    type: Number,
    default: 0
  },
  // Unpaid cancellation fee carried onto this booking's bill
  penalty: {
    type: Number,
    default: 0
  },
  platformFee: {
    type: Number,
    default: 29
  },
  workerPayout: {
    type: Number,
    default: 0
  },
  platformEarning: {
    type: Number,
    default: 0
  },
  workerCommissionRate: {
    type: Number,
    default: 0
  },
  totalAmount: {
    type: Number,
    default: 0
  },

  // ==========================================
  // 4. PAYMENT INFORMATION
  // ==========================================
  paymentStatus: {
    type: String,
    enum: Object.values(PAYMENT_STATUS),
    default: PAYMENT_STATUS.PENDING,
    index: true
  },
  paymentMethod: {
    type: String, // 'wallet', 'razorpay', 'online', 'cash', 'card', 'plan_benefit'
    default: null
  },
  paymentId: {
    type: String,
    default: null
  },
  razorpayOrderId: {
    type: String,
    default: null,
    index: true
  },
  // Refunds issued against this booking (admin → Razorpay or customer wallet)
  refundedAmount: { type: Number, default: 0 },
  refunds: [{
    amount: Number,
    method: { type: String, enum: ['razorpay', 'wallet'] },
    refundId: String,
    status: { type: String, enum: ['pending', 'processed', 'failed'], default: 'pending' },
    reason: String,
    disputeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispute', default: null },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    at: { type: Date, default: Date.now }
  }],
  razorpayPaymentId: {
    type: String,
    default: null
  },
  razorpayQrId: {
    type: String,
    default: null,
    index: true
  },
  // Cash Collection Details
  cashCollected: {
    type: Boolean,
    default: false
  },
  cashCollectedAt: {
    type: Date,
    default: null
  },
  cashCollectedBy: {
    type: String,
    enum: ['vendor', 'worker'],
    default: null
  },
  cashCollectorId: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'cashCollectedBy',
    default: null
  },

  // ==========================================
  // 5. ADDRESS INFORMATION
  // ==========================================
  address: {
    type: { type: String, default: 'home' },
    addressLine1: { type: String, required: true },
    addressLine2: { type: String, default: '' },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
    landmark: { type: String, default: '' },
    lat: { type: Number, default: null },
    lng: { type: Number, default: null }
  },

  // ==========================================
  // 6. SCHEDULING
  // ==========================================
  scheduledDate: {
    type: Date,
    required: [true, 'Scheduled date is required'],
    index: true
  },
  scheduledTime: {
    type: String,
    required: [true, 'Scheduled time is required']
  },
  timeSlot: {
    start: { type: String, required: true },
    end: { type: String, required: true },
    date: { type: String }, // redundant but kept for frontend convenience format
    time: { type: String }  // redundant but kept for frontend convenience format
  },
  scheduledStartAt: {
    type: Date,
    default: null,
    index: true
  },
  scheduledEndAt: {
    type: Date,
    default: null
  },

  // ==========================================
  // 7. STATUS & TRACKING
  // ==========================================
  bookingType: {
    type: String,
    enum: ['instant', 'scheduled'],
    default: 'scheduled',
    index: true
  },
  status: {
    type: String,
    enum: Object.values(BOOKING_STATUS),
    default: BOOKING_STATUS.PENDING,
    index: true
  },
  workerResponse: {
    type: String,
    enum: ['PENDING', 'ACCEPTED', 'REJECTED'],
    default: 'PENDING'
  },
  // Timestamps
  acceptedAt: { type: Date, default: null },
  assignedAt: { type: Date, default: null },
  journeyStartedAt: { type: Date, default: null },
  arrivedAt: { type: Date, default: null },
  startedAt: { type: Date, default: null },
  visitedAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  paidAt: { type: Date, default: null },

  // ==========================================
  // 8. SECURITY & OTPs
  // ==========================================
  visitOtp: {
    type: String,
    select: false
  },
  otpExpiresAt: {
    type: Date,
    default: null
  },
  otpAttempts: {
    type: Number,
    default: 0
  },
  paymentOtp: {
    type: String,
    select: false
  },
  customerConfirmationOTP: {
    type: String,
    default: null
  },
  customerConfirmed: {
    type: Boolean,
    default: false
  },
  customerSignature: {
    type: String,
    default: null
  },

  // ==========================================
  // 9. WORK COMPLETION
  // ==========================================
  // ==========================================
  // 9. WORK COMPLETION
  // ==========================================
  workPhotos: [{
    type: String
  }],
  // Pictures of the problem, added by the customer at checkout
  customerPhotos: [{
    type: String
  }],
  progressVideos: [{
    type: String
  }],
  materials: [{
    name: { type: String, required: true },
    quantity: { type: Number, default: 1 },
    cost: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' }
  }],
  completionReport: { 
    type: String, 
    default: null 
  },
  expenses: [{
    expenseType: { type: String, required: true },
    amount: { type: Number, required: true },
    description: { type: String },
    billImage: { type: String },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' }
  }],
  visitLocation: {
    lat: Number,
    lng: Number,
    address: String,
    verifiedAt: Date
  },
  workDoneDetails: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Note: Detailed billing (items/parts) is now handled by VendorBill model
  // workDoneDetails and extraCharges are deprecated in favor of VendorBill

  // ==========================================
  // 10. CANCELLATION
  // ==========================================
  cancelledAt: { type: Date, default: null },
  cancellationReason: { type: String, default: null },
  cancelledBy: { type: String, default: null },

  // ==========================================
  // 11. REVIEW & RATING
  // ==========================================
  rating: { type: Number, default: null, min: 1, max: 5 },
  review: { type: String, default: null },
  reviewImages: [{ type: String }],
  reviewedAt: { type: Date, default: null },

  // ==========================================
  // 12. SETTLEMENT (Worker/User)
  // ==========================================
  workerPaymentStatus: {
    type: String,
    enum: ['PENDING', 'PAID', 'SUCCESS'],
    default: 'PENDING'
  },
  isWorkerPaid: { type: Boolean, default: false },
  workerPaidAt: { type: Date, default: null },
  finalSettlementStatus: {
    type: String,
    enum: ['PENDING', 'DONE'],
    default: 'PENDING'
  },

  // ==========================================
  // 13. NOTES
  // ==========================================
  vendorNotes: { type: String, default: null },
  workerNotes: { type: String, default: null },
  structuredNotes: {
    issueFound: { type: String, default: null },
    resolutionDetails: { type: String, default: null },
    additionalRemarks: { type: String, default: null }
  }

}, {
  timestamps: true
});

// Generate unique booking number
bookingSchema.pre('validate', async function (next) {
  if (this.isNew && !this.bookingNumber) {
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    this.bookingNumber = `BK${timestamp}${random}`;
  }
  next();
});

// Core compound indexes
bookingSchema.index({ createdAt: -1 });
bookingSchema.index({ status: 1, createdAt: -1 });
bookingSchema.index({ userId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ vendorId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ workerId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ scheduledDate: 1, status: 1 });
bookingSchema.index({ paymentStatus: 1, status: 1 });

// ── PERFORMANCE INDEXES (added for wave-scheduler & dashboard queries) ──
// Scheduler: Booking.find({ status: 'searching', waveStartedAt: { $ne: null } })
bookingSchema.index({ status: 1, waveStartedAt: 1 });
// Reject/Accept: Booking.findOne({ notifiedVendors: vendorId, status: ... })
bookingSchema.index({ notifiedVendors: 1, status: 1 });
bookingSchema.index({ notifiedWorkers: 1, status: 1 });
bookingSchema.index({ notifiedEngineers: 1, status: 1 });
bookingSchema.index({ 'currentOffer.offerId': 1 });
bookingSchema.index({ engineerId: 1, status: 1, createdAt: -1 });
// Wave filter: potentialVendors.vendorId lookup
bookingSchema.index({ 'potentialVendors.vendorId': 1 });
// Dashboard: $or on { vendorId: null, serviceCategory: ..., status: ... }
bookingSchema.index({ vendorId: 1, serviceCategory: 1, status: 1 });

// Every status change lands on the booking timeline (admin "Timeline" view),
// even from code paths that don't write one themselves. Skips a status the
// controller already recorded in the last minute.
const TIMELINE_TITLES = {
  searching_worker: 'Searching for professionals', worker_assigned: 'Professional assigned', assigned: 'Professional assigned',
  accepted: 'Booking accepted', journey_started: 'Professional on the way', arrived: 'Professional arrived',
  visited: 'Visit verified with OTP', service_started: 'Service started', in_progress: 'Work in progress',
  work_done: 'Work completed', completed: 'Booking completed', paid: 'Payment received', cancelled: 'Booking cancelled',
  refunded: 'Payment refunded', disputed: 'Dispute raised', admin_action_required: 'Needs admin action', scheduled: 'Booking scheduled'
};
bookingSchema.pre('save', function (next) {
  this.$locals.statusChanged = this.isModified('status');
  next();
});
bookingSchema.post('save', async function (doc) {
  if (!doc.$locals?.statusChanged || !doc.status) return;
  try {
    const BookingTimeline = mongoose.models.BookingTimeline || require('./BookingTimeline');
    const recent = await BookingTimeline.exists({ bookingId: doc._id, status: doc.status, createdAt: { $gte: new Date(Date.now() - 60 * 1000) } });
    if (recent) return;
    await BookingTimeline.create({
      bookingId: doc._id,
      status: doc.status,
      title: TIMELINE_TITLES[doc.status] || `Status: ${doc.status.replace(/_/g, ' ')}`,
      actorRole: 'system'
    });
  } catch (err) {
    console.warn('[Booking] timeline hook:', err.message);
  }
});

module.exports = mongoose.model('Booking', bookingSchema);
