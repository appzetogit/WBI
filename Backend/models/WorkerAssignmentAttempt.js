const mongoose = require('mongoose');

const workerAssignmentAttemptSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true,
    index: true
  },
  targetRole: {
    type: String,
    enum: ['worker', 'engineer', 'vendor'],
    default: 'worker',
    index: true
  },
  targetId: {
    type: mongoose.Schema.Types.ObjectId,
    default: null,
    index: true
  },
  poolType: {
    type: String,
    enum: ['independentEngineer', 'vendor', 'worker', null],
    default: null
  },
  offerId: {
    type: String,
    default: null,
    index: true
  },
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Worker',
    required: false,
    default: null,
    index: true
  },
  engineerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Engineer',
    default: null,
    index: true
  },
  vendorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vendor',
    default: null,
    index: true
  },
  roundNumber: { type: Number, default: 1 },
  radiusKm: { type: Number, default: 5 },
  status: {
    type: String,
    enum: ['sent', 'accepted', 'rejected', 'timeout', 'expired'],
    default: 'sent'
  },
  distanceKm: { type: Number, default: null },
  expiresAt: { type: Date, default: null },
  reason: { type: String, default: null },
  sentAt: { type: Date, default: Date.now },
  respondedAt: { type: Date, default: null },
  responseTimeSec: { type: Number, default: null }
}, {
  timestamps: true
});

workerAssignmentAttemptSchema.index({ bookingId: 1, workerId: 1 });
workerAssignmentAttemptSchema.index({ bookingId: 1, targetRole: 1, targetId: 1 });
workerAssignmentAttemptSchema.index({ bookingId: 1, offerId: 1 });
workerAssignmentAttemptSchema.index({ status: 1 });

module.exports = mongoose.model('WorkerAssignmentAttempt', workerAssignmentAttemptSchema);
