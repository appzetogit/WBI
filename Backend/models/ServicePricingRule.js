const mongoose = require('mongoose');

const servicePricingRuleSchema = new mongoose.Schema({
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'OneTimeService',
    required: true,
    index: true
  },
  cityId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'City',
    default: null // null means applies to all cities
  },
  // Blank (null) means "use the global Settings value"
  visitCharge: {
    type: Number,
    default: null,
    min: 0
  },
  platformFee: {
    type: Number,
    default: null,
    min: 0
  },
  gstPercent: {
    type: Number,
    default: null,
    min: 0,
    max: 100
  },
  discount: {
    type: Number,
    default: 0,
    min: 0
  },
  emergencyFee: {
    type: Number,
    default: 0,
    min: 0
  },
  scheduleFee: {
    type: Number,
    default: 0,
    min: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('ServicePricingRule', servicePricingRuleSchema);
