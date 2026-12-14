const VendorOpsJob = require('../models/VendorOpsJob');
const B2BJob = require('../models/B2BJob');

const OPS_ASSIGNED = ['pending_acceptance', 'accepted'];
const OPS_IN_PROGRESS = ['en_route', 'on_site', 'in_progress'];
const OPS_COMPLETED = ['completed'];

const opsStatusQuery = (tab) => {
  if (tab === 'assigned') return { $in: OPS_ASSIGNED };
  if (tab === 'in_progress') return { $in: OPS_IN_PROGRESS };
  if (tab === 'completed') return { $in: OPS_COMPLETED };
  return { $nin: ['cancelled', 'rejected'] };
};

const mapOpsJobForList = (job) => ({
  _id: job._id,
  isOpsJob: true,
  status: job.status,
  serviceName: job.title,
  serviceId: { title: job.title },
  address: { city: job.city || '', addressLine1: job.address || '' },
  finalAmount: job.budget || 0,
  basePrice: job.budget || 0,
  scheduledDate: job.scheduledAt || job.assignedAt || job.createdAt,
  createdAt: job.createdAt,
  clientName: job.clientName,
  jobCode: job.jobCode,
  city: job.city
});

async function fetchOpsJobsForEngineer(engineerId, tab = 'all') {
  const filter = {
    engineerId,
    status: opsStatusQuery(tab)
  };
  const jobs = await VendorOpsJob.find(filter).sort({ createdAt: -1 }).limit(100).lean();
  return jobs.map(mapOpsJobForList);
}

async function countOpsJobsForEngineer(engineerId) {
  const base = { engineerId, status: { $nin: ['cancelled', 'rejected'] } };
  const [all, assigned, inProgress, completed] = await Promise.all([
    VendorOpsJob.countDocuments(base),
    VendorOpsJob.countDocuments({ engineerId, status: { $in: OPS_ASSIGNED } }),
    VendorOpsJob.countDocuments({ engineerId, status: { $in: OPS_IN_PROGRESS } }),
    VendorOpsJob.countDocuments({ engineerId, status: { $in: OPS_COMPLETED } })
  ]);
  return { all, assigned, in_progress: inProgress, completed };
}

// B2B jobs assigned to the engineer. Offers not yet taken are not "my jobs".
const B2B_TAB_STATUSES = {
  assigned: ['pending', 'searching_engineer', 'assigned', 'accepted'],
  in_progress: ['travelling', 'arrived', 'in_progress', 'completion_submitted', 'admin_review', 'on_hold', 'escalated', 'revision_required'],
  completed: ['completed', 'closed']
};

const b2bQuery = (engineerId, tab) => ({
  assignedTo: engineerId,
  status: tab === 'all' ? { $nin: ['cancelled', 'rejected'] } : { $in: B2B_TAB_STATUSES[tab] || [tab] }
});

async function fetchB2BJobsForEngineer(engineerId, tab = 'all', limit = 100) {
  const jobs = await B2BJob.find(b2bQuery(engineerId, tab))
    .sort({ preferredDate: -1, createdAt: -1 })
    .limit(limit)
    .select('jobId service city address charge preferredDate preferredTime createdAt status')
    .lean();
  return jobs.map((job) => ({
    _id: job._id,
    isB2BJob: true,
    jobType: 'b2b',
    jobCode: job.jobId,
    serviceName: job.service,
    city: job.address || job.city,
    finalAmount: job.charge || 0,
    scheduledDate: job.preferredDate || job.createdAt,
    // The visit time is its own field; the date carries no real time of day.
    scheduledTime: job.preferredTime || '',
    createdAt: job.createdAt,
    status: job.status
  }));
}

async function countB2BJobsForEngineer(engineerId) {
  const [all, assigned, inProgress, completed] = await Promise.all(
    ['all', 'assigned', 'in_progress', 'completed'].map((tab) => B2BJob.countDocuments(b2bQuery(engineerId, tab)))
  );
  return { all, assigned, in_progress: inProgress, completed };
}

module.exports = {
  B2B_TAB_STATUSES,
  fetchB2BJobsForEngineer,
  countB2BJobsForEngineer,
  mapOpsJobForList,
  fetchOpsJobsForEngineer,
  countOpsJobsForEngineer
};
