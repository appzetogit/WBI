const mongoose = require('mongoose');

const serviceIssueSchema = new mongoose.Schema({
  serviceId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'OneTimeService',
    required: true,
    index: true
  },
  brandIds: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ServiceBrand'
  }],
  title: {
    type: String,
    required: true,
    trim: true
  },
  icon: {
    type: String,
    default: null
  },
  // Names of the services to preselect when the customer picks this issue.
  // Names, not ids, so one choice also covers brand-specific copies.
  recommendedServices: [{
    type: String,
    trim: true
  }],
  allowMultiple: {
    type: Boolean,
    default: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  sortOrder: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('ServiceIssue', serviceIssueSchema);
