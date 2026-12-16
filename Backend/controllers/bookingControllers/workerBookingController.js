const Booking = require('../../models/Booking');
const { validationResult } = require('express-validator');
const { BOOKING_STATUS, PAYMENT_STATUS } = require('../../utils/constants');
const {
  fetchOpsJobsForEngineer,
  countOpsJobsForEngineer,
  fetchB2BJobsForEngineer,
  countB2BJobsForEngineer
} = require('../../utils/engineerUnifiedJobs');

/**
 * Get assigned jobs for worker
 */
const getAssignedJobs = async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    console.log('[ENGINEER_JOBS_API_HIT] Status:', status, 'Page:', page);
    console.log('[ENGINEER_AUTH_USER] Role:', req.userRole, 'ID:', req.user?.id || req.user?._id);

    const workerId = req.user?.id || req.user?._id;
    
    if (!workerId) {
      console.log('[ENGINEER_PROFILE_FOUND] Missing workerId/engineerId');
      return res.status(400).json({
        success: false,
        message: "Failed to load engineer jobs",
        error: "User profile ID not found in token"
      });
    }

    console.log('[ENGINEER_PROFILE_FOUND] ID:', workerId);

    // Build query (supports both Field Workers and Independent/Vendor Engineers)
    const baseQuery = {
      $or: [
        { workerId },
        { engineerId: workerId },
        { workerId: null, notifiedWorkers: workerId, status: BOOKING_STATUS.CONFIRMED },
        { engineerId: null, notifiedEngineers: workerId, status: BOOKING_STATUS.CONFIRMED }
      ]
    };
    
    let query = { ...baseQuery };
    if (status && status !== 'all') {
      if (status === 'assigned') {
        query.status = { $in: [BOOKING_STATUS.ASSIGNED, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.ACCEPTED, BOOKING_STATUS.WORKER_ASSIGNED] };
      } else if (status === 'in_progress') {
        query.status = { $in: [BOOKING_STATUS.JOURNEY_STARTED, BOOKING_STATUS.VISITED, BOOKING_STATUS.IN_PROGRESS] };
      } else if (status === 'completed') {
        query.status = { $in: [BOOKING_STATUS.WORK_DONE, BOOKING_STATUS.COMPLETED] };
      } else {
        query.status = status;
      }
    }

    console.log('[ENGINEER_JOBS_QUERY]', JSON.stringify(query));

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get bookings
    const bookings = await Booking.find(query)
      .populate('userId', 'name phone email')
      .populate('vendorId', 'name businessName phone')
      .populate('serviceId', 'title iconUrl categoryIcon')
      .populate('categoryId', 'title slug')
      .sort({ scheduledDate: -1, createdAt: -1 })
      // The page is cut after the job types are merged, so read up to its end.
      .limit(skip + parseInt(limit))
      .lean();

    // Get total count
    const total = await Booking.countDocuments(query);

    // Get dynamic counts for tabs
    const [allCount, assignedCount, inProgressCount, completedCount] = await Promise.all([
      Booking.countDocuments(baseQuery),
      Booking.countDocuments({ ...baseQuery, status: { $in: [BOOKING_STATUS.ASSIGNED, BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.ACCEPTED, BOOKING_STATUS.WORKER_ASSIGNED] } }),
      Booking.countDocuments({ ...baseQuery, status: { $in: [BOOKING_STATUS.JOURNEY_STARTED, BOOKING_STATUS.VISITED, BOOKING_STATUS.IN_PROGRESS] } }),
      Booking.countDocuments({ ...baseQuery, status: { $in: [BOOKING_STATUS.WORK_DONE, BOOKING_STATUS.COMPLETED] } })
    ]);

    const tab = status && status !== 'all' ? status : 'all';
    // Sign-in issues 'ENGINEER'; compare without case, as isEngineer accepts both.
    const isEngineerRequest = String(req.userRole).toLowerCase() === 'engineer';
    const noCounts = { all: 0, assigned: 0, in_progress: 0, completed: 0 };
    const [opsJobs, opsCounts, b2bJobs, b2bCounts] = await Promise.all([
      fetchOpsJobsForEngineer(workerId, tab),
      countOpsJobsForEngineer(workerId),
      isEngineerRequest ? fetchB2BJobsForEngineer(workerId, tab, skip + parseInt(limit)) : [],
      isEngineerRequest ? countB2BJobsForEngineer(workerId) : noCounts
    ]);

    const merged = [...opsJobs, ...b2bJobs, ...(bookings || [])].sort((a, b) => {
      const da = new Date(a.scheduledDate || a.createdAt || 0).getTime();
      const db = new Date(b.scheduledDate || b.createdAt || 0).getTime();
      return db - da;
    });

    const tabTotals = {
      all: allCount + opsCounts.all + b2bCounts.all,
      assigned: assignedCount + opsCounts.assigned + b2bCounts.assigned,
      in_progress: inProgressCount + opsCounts.in_progress + b2bCounts.in_progress,
      completed: completedCount + opsCounts.completed + b2bCounts.completed
    };
    const mergedTotal = tabTotals[tab] ?? merged.length;

    return res.status(200).json({
      success: true,
      jobs: merged.slice(skip, skip + parseInt(limit)),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: mergedTotal,
        pages: Math.ceil(mergedTotal / parseInt(limit)) || 0
      },
      counts: { ...tabTotals, inProgress: tabTotals.in_progress }
    });

  } catch (error) {
    console.error('[ENGINEER_JOBS_ERROR]', error);
    return res.status(500).json({
      success: false,
      message: "Failed to load engineer jobs",
      error: error.message || "Internal server error"
    });
  }
};

/**
 * Get job details by ID
 */
const getJobById = async (req, res) => {
  try {
    const workerId = req.user.id;
    const { id } = req.params;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { engineerId: workerId },
        { notifiedWorkers: workerId },
        { notifiedEngineers: workerId }
      ]
    })
      .populate('userId', 'name phone email')
      .populate('vendorId', 'name businessName phone email address')
      .populate('serviceId', 'title description iconUrl images')
      .populate('categoryId', 'title slug')
      .select('+paymentOtp')
      .lean();

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    res.status(200).json({
      success: true,
      data: booking
    });
  } catch (error) {
    console.error('Get job error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch job. Please try again.'
    });
  }
};

/**
 * Update job status
 */
const updateJobStatus = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const workerId = req.user.id;
    const { id } = req.params;
    const { status, finalSettlementStatus, workerPaymentStatus } = req.body;

    const booking = await Booking.findOne({ _id: id, $or: [{ workerId }, { engineerId: workerId }] });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Validate status transition if status is changing
    if (status && status !== booking.status) {
      const validTransitions = {
        [BOOKING_STATUS.ASSIGNED]: [BOOKING_STATUS.VISITED, BOOKING_STATUS.IN_PROGRESS],
        [BOOKING_STATUS.CONFIRMED]: [BOOKING_STATUS.ASSIGNED, BOOKING_STATUS.IN_PROGRESS],
        [BOOKING_STATUS.VISITED]: [BOOKING_STATUS.WORK_DONE, BOOKING_STATUS.COMPLETED],
        [BOOKING_STATUS.IN_PROGRESS]: [BOOKING_STATUS.WORK_DONE, BOOKING_STATUS.COMPLETED],
        [BOOKING_STATUS.WORK_DONE]: [BOOKING_STATUS.COMPLETED],
        [BOOKING_STATUS.JOURNEY_STARTED]: [BOOKING_STATUS.VISITED, BOOKING_STATUS.IN_PROGRESS]
      };

      if (!validTransitions[booking.status]?.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Invalid status transition from ${booking.status} to ${status}`
        });
      }

      // Update booking status
      booking.status = status;

      if (status === BOOKING_STATUS.IN_PROGRESS && !booking.startedAt) {
        booking.startedAt = new Date();
      }

      if (status === BOOKING_STATUS.VISITED && !booking.startedAt) {
        booking.startedAt = new Date();
      }

      if (status === BOOKING_STATUS.COMPLETED) {
        booking.completedAt = new Date();
      }

      // Emit socket event for real-time update to user
      const io = req.app.get('io');
      if (io) {
        io.to(`user_${booking.userId}`).emit('booking_updated', {
          bookingId: booking._id,
          status: booking.status,
          message: `Job status updated to ${booking.status}`
        });
      }

      // Add Push Notification for User
      const { createNotification } = require('../notificationControllers/notificationController');

      if (status === BOOKING_STATUS.IN_PROGRESS) {
        await createNotification({
          userId: booking.userId,
          type: 'work_started',
          title: 'Work In Progress',
          message: 'Professional has started working on your service.',
          relatedId: booking._id,
          relatedType: 'booking',
          priority: 'high',
          pushData: { type: 'in_progress', bookingId: booking._id.toString(), link: `/user/booking/${booking._id}` }
        });
      }

    }

    // Update additional fields
    if (finalSettlementStatus) booking.finalSettlementStatus = finalSettlementStatus;
    if (workerPaymentStatus) {
      booking.workerPaymentStatus = workerPaymentStatus;
      if (workerPaymentStatus === 'PAID' || workerPaymentStatus === 'SUCCESS') {
        booking.isWorkerPaid = true;
        booking.workerPaidAt = booking.workerPaidAt || new Date();
      }
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Job status updated successfully',
      data: booking
    });
  } catch (error) {
    console.error('Update job status error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update job status. Please try again.'
    });
  }
};

/**
 * Mark job as started (Journey Started)
 */
const startJob = async (req, res) => {
  try {
    const workerId = req.user.id;
    const { id } = req.params;

    const booking = await Booking.findOne({ _id: id, $or: [{ workerId }, { engineerId: workerId }] });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    if (booking.status !== BOOKING_STATUS.ASSIGNED && 
        booking.status !== BOOKING_STATUS.CONFIRMED && 
        booking.status !== BOOKING_STATUS.ACCEPTED &&
        booking.status !== BOOKING_STATUS.WORKER_ASSIGNED) {
      return res.status(400).json({
        success: false,
        message: `Cannot start journey with status: ${booking.status}`
      });
    }

    // Generate Visit OTP
    const otp = (process.env.NODE_ENV !== 'production' && process.env.USE_DEFAULT_OTP === 'true')
      ? '1234'
      : Math.floor(1000 + Math.random() * 9000).toString();

    // Update booking
    booking.status = BOOKING_STATUS.JOURNEY_STARTED;
    booking.journeyStartedAt = new Date();
    booking.visitOtp = otp; // In production, hash this!

    await booking.save();

    // Notify user with OTP
    const { createNotification } = require('../notificationControllers/notificationController');
    await createNotification({
      userId: booking.userId,
      type: 'worker_started',
      title: 'Worker Started Journey',
      message: `Worker is on the way! specific OTP for site visit verification is: ${otp}. Please share this with worker upon arrival.`,
      relatedId: booking._id,
      relatedType: 'booking',
      priority: 'high',
      pushData: {
        type: 'journey_started',
        bookingId: booking._id.toString(),
        visitOtp: otp,
        link: `/user/booking/${booking._id}`
      }
    });

    // Notify vendor
    await createNotification({
      vendorId: booking.vendorId,
      type: 'worker_started',
      title: 'Worker Started Journey',
      message: `Your worker has started the journey for booking ${booking.bookingNumber}.`,
      relatedId: booking._id,
      relatedType: 'booking',
      pushData: {
        type: 'journey_started',
        bookingId: booking._id.toString(),
        link: `/vendor/bookings/${booking._id}`
      }
    });

    // Explicitly emit socket event
    const io = req.app.get('io');
    if (io) {
      io.to(`user_${booking.userId}`).emit('booking_updated', {
        bookingId: booking._id,
        status: BOOKING_STATUS.JOURNEY_STARTED,
        visitOtp: otp
      });

      // Socket notification removed - createNotification already handles this
    }

    res.status(200).json({
      success: true,
      message: 'Journey started, OTP sent to user',
      data: booking
    });
  } catch (error) {
    console.error('Start job error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to start job. Please try again.'
    });
  }
};

/**
 * Worker Reached Location
 * Notify user to share OTP
 */
const workerReachedLocation = async (req, res) => {
  try {
    const workerId = req.user.id;
    const { id } = req.params;

    // Need visitOtp to resend it
    const booking = await Booking.findOne({ _id: id, $or: [{ workerId }, { engineerId: workerId }] }).select('+visitOtp');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    if (booking.status !== BOOKING_STATUS.JOURNEY_STARTED) {
      return res.status(400).json({ success: false, message: 'Journey not started yet' });
    }

    const otp = booking.visitOtp;

    // Notify user
    const { createNotification } = require('../notificationControllers/notificationController');
    await createNotification({
      userId: booking.userId,
      type: 'vendor_reached',
      title: 'Professional has Reached!',
      message: `Professional has reached your location. Please share this OTP: ${otp}`,
      relatedId: booking._id,
      relatedType: 'booking',
      priority: 'high',
      pushData: {
        type: 'vendor_reached',
        bookingId: booking._id.toString(),
        visitOtp: otp,
        link: `/user/booking/${booking._id}`
      }
    });

    res.status(200).json({ success: true, message: 'User notified that professional reached' });
  } catch (error) {
    console.error('Worker reached location error:', error);
    res.status(500).json({ success: false, message: 'Failed to notify user' });
  }
};

/**
 * Verify Site Visit with OTP
 */
const verifyVisit = async (req, res) => {
  try {
    const workerId = req.user.id;
    const { id } = req.params;
    const { otp, location } = req.body;

    // Use query to select visitOtp which is usually hidden
    const booking = await Booking.findOne({ _id: id, $or: [{ workerId }, { engineerId: workerId }] }).select('+visitOtp');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    if (booking.status !== BOOKING_STATUS.JOURNEY_STARTED) {
      return res.status(400).json({ success: false, message: 'Worker has not started journey yet' });
    }

    if (booking.visitOtp !== otp) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Update status
    booking.status = BOOKING_STATUS.VISITED;
    booking.visitedAt = new Date();
    booking.startedAt = new Date(); // Legacy compatibility
    booking.visitOtp = undefined; // Clear OTP
    if (location) {
      booking.visitLocation = {
        ...location,
        verifiedAt: new Date()
      };
    }

    await booking.save();

    // Notify user
    // Notify user
    const { createNotification } = require('../notificationControllers/notificationController');
    await createNotification({
      userId: booking.userId,
      type: 'visit_verified',
      title: 'Visit Verified',
      message: `The professional has arrived and verified the visit. Service is now in progress.`,
      relatedId: booking._id,
      relatedType: 'booking',
      priority: 'high', // Ensure high priority
      pushData: {
        type: 'visit_verified',
        bookingId: booking._id.toString(),
        link: `/user/booking/${booking._id}`
      }
    });

    // Emit socket event for real-time update
    const io = req.app.get('io');
    if (io) {
      io.to(`user_${booking.userId}`).emit('booking_updated', {
        bookingId: booking._id,
        status: booking.status,
        message: 'Visit verified successful'
      });
      // Socket notification removed - createNotification already handles this
    }

    res.status(200).json({
      success: true,
      message: 'Site visit verified successfully',
      data: booking
    });
  } catch (error) {
    console.error('Verify visit error:', error);
    res.status(500).json({ success: false, message: 'Failed to verifying visit' });
  }
};

/**
 * Mark job as completed (Work Done) & Generate Payment OTP
 */
const completeJob = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;
    const { workPhotos, workDoneDetails, customerSignature, completionReport } = req.body;

    // Only the assigned worker/engineer may complete — a merely notified worker never won the job.
    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { engineerId: workerId }
      ]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Work can only be completed once the visit OTP is verified (or to re-submit a done job).
    const completableStatuses = [
      BOOKING_STATUS.VISITED,
      BOOKING_STATUS.SERVICE_STARTED,
      BOOKING_STATUS.IN_PROGRESS,
      BOOKING_STATUS.WORK_DONE
    ];
    if (!completableStatuses.includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Job cannot be completed from status "${booking.status}". Verify the visit OTP first.`
      });
    }

    // Prepaid means money was actually captured — the chosen method alone is not a payment.
    const isPrepaid = booking.paymentStatus === 'paid' || booking.paymentStatus === 'success';

    // Update booking status
    if (isPrepaid) {
      booking.status = BOOKING_STATUS.COMPLETED;
    } else {
      booking.status = BOOKING_STATUS.WORK_DONE;
    }
    booking.completedAt = booking.completedAt || new Date();

    // Reuse existing Payment OTP or generate new one
    const defaultOtp = (process.env.NODE_ENV !== 'production' && process.env.USE_DEFAULT_OTP === 'true')
      ? '1234'
      : Math.floor(1000 + Math.random() * 9000).toString();
    const payOtp = booking.paymentOtp || defaultOtp;
    booking.paymentOtp = payOtp;

    if (workPhotos && Array.isArray(workPhotos)) {
      booking.workPhotos = workPhotos;
    }
    if (workDoneDetails) {
      booking.workDoneDetails = workDoneDetails;
    }
    if (customerSignature) {
      booking.customerSignature = customerSignature;
    }
    if (completionReport) {
      booking.completionReport = completionReport;
    }

    // If Prepaid / Online Paid, credit worker/vendor wallet immediately if not yet credited
    if (isPrepaid && !booking.isWorkerPaid) {
      const VendorBill = require('../../models/VendorBill');
      const vendorBill = await VendorBill.findOne({ bookingId: booking._id });

      let workerPayout = 0;
      if (vendorBill && (vendorBill.vendorTotalEarning || vendorBill.workerEarning)) {
        workerPayout = Number(vendorBill.vendorTotalEarning || vendorBill.workerEarning) || 0;
      } else if (booking.workerPayout && booking.workerPayout > 0) {
        workerPayout = Number(booking.workerPayout);
      } else if (booking.subTotal && booking.subTotal > 0) {
        const commissionRate = booking.workerCommissionRate || 20;
        workerPayout = Math.round((booking.subTotal * (1 - commissionRate / 100)) * 100) / 100;
      } else if (booking.finalAmount && booking.finalAmount > 0) {
        workerPayout = Math.round((booking.finalAmount * 0.8) * 100) / 100;
      }

      booking.workerPayout = workerPayout;

      if (booking.vendorId) {
        const Vendor = require('../../models/Vendor');
        await Vendor.findByIdAndUpdate(booking.vendorId, {
          $inc: { 'wallet.earnings': workerPayout }
        });
      }

      const WorkerModel = require('../../models/Worker');
      const targetWorkerId = booking.workerId || workerId;
      const workerDoc = await WorkerModel.findById(targetWorkerId);
      if (workerDoc) {
        if (!workerDoc.wallet) {
          workerDoc.wallet = { balance: 0, totalEarnings: 0, pendingBalance: 0, withdrawnAmount: 0 };
        }
        workerDoc.wallet.balance = (workerDoc.wallet.balance || 0) + workerPayout;
        workerDoc.wallet.totalEarnings = (workerDoc.wallet.totalEarnings || 0) + workerPayout;
        workerDoc.completedJobs = (workerDoc.completedJobs || 0) + 1;
        await workerDoc.save();

        const Transaction = require('../../models/Transaction');
        await Transaction.create({
          workerId: targetWorkerId,
          bookingId: booking._id,
          type: 'earnings_credit',
          amount: workerPayout,
          status: 'completed',
          paymentMethod: 'wallet',
          description: `Earning ₹${workerPayout} credited for booking #${booking.bookingNumber} (Online Payment)`,
          metadata: {
            type: 'earnings_increase',
            workerPayout,
            finalAmount: booking.finalAmount
          }
        });
      }

      booking.isWorkerPaid = true;
      booking.workerPaymentStatus = 'SUCCESS';

      // Record platform daily earning for Admin reports & dashboards
      try {
        const { recordBookingEarning } = require('../../services/earningTrackerService');
        await recordBookingEarning({
          date: booking.completedAt || new Date(),
          totalRevenue: booking.finalAmount || 0,
          platformCommission: booking.platformEarning || ((booking.finalAmount || 0) - workerPayout),
          vendorEarnings: workerPayout,
          totalGST: booking.tax || 0,
          totalTDS: 0
        });
      } catch (earnErr) {
        console.warn('[EarningTracker] Non-blocking tracking error:', earnErr.message);
      }
    }

    await booking.save();

    // Notify user
    const { createNotification } = require('../notificationControllers/notificationController');

    // 1. Notify user that work is completed and billing is being prepared
    await createNotification({
      userId: booking.userId,
      type: 'work_completed',
      title: 'Work Completed',
      message: `Work finished! Please check job summary.`,
      relatedId: booking._id,
      relatedType: 'booking',
      priority: 'high',
      pushData: {
        type: 'work_completed',
        bookingId: booking._id.toString(),
        link: `/user/booking/${booking._id}`
      }
    });

    if (!isPrepaid) {
      // 2. Notify user with Final Bill and OTP for COD
      await createNotification({
        userId: booking.userId,
        type: 'work_done',
        title: 'Billing Ready',
        message: `Bill Generated: ₹${booking.finalAmount}. Your verification OTP is ${payOtp}. Please verify and share OTP to complete.`,
        relatedId: booking._id,
        relatedType: 'booking',
        priority: 'high',
        pushData: {
          type: 'work_done',
          bookingId: booking._id.toString(),
          paymentOtp: payOtp,
          link: `/user/booking/${booking._id}`
        }
      });
    }

    // Notify vendor
    if (booking.vendorId) {
      await createNotification({
        vendorId: booking.vendorId,
        type: 'worker_completed',
        title: 'Work Done',
        message: `Your worker has marked work as done for booking ${booking.bookingNumber}.`,
        relatedId: booking._id,
        relatedType: 'booking',
        pushData: {
          type: 'worker_completed',
          bookingId: booking._id.toString(),
          link: `/vendor/bookings/${booking._id}`
        }
      });
    }

    // Explicitly emit socket event to ensure user gets real-time update
    const io = req.app.get('io');
    if (io) {
      io.to(`user_${booking.userId}`).emit('booking_updated', {
        bookingId: booking._id,
        status: booking.status
      });
    }

    res.status(200).json({
      success: true,
      message: isPrepaid ? 'Job completed and payment settled successfully' : 'Work done marked, OTP sent to user',
      data: booking
    });
  } catch (error) {
    console.error('Complete job error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to complete job. Please try again.'
    });
  }
};

/**
 * Collect Cash & Complete Booking
 * Uses VendorBill as the single source of truth for earnings.
 */
const collectCash = async (req, res) => {
  try {
    const workerId = req.user.id;
    const { id } = req.params;
    const { otp } = req.body;

    const booking = await Booking.findOne({ _id: id, $or: [{ workerId }, { engineerId: workerId }] }).select('+paymentOtp');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    if (booking.status !== BOOKING_STATUS.WORK_DONE) {
      return res.status(400).json({ success: false, message: 'Work is not marked as done yet' });
    }

    if (booking.paymentOtp !== otp) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Fetch VendorBill (if any) or fallback to booking details
    const VendorBill = require('../../models/VendorBill');
    const bill = await VendorBill.findOne({ bookingId: booking._id });

    const grandTotal = bill ? (Number(bill.grandTotal) || 0) : (Number(booking.finalAmount) || 0);

    let vendorEarning = 0;
    if (bill && (bill.vendorTotalEarning || bill.workerEarning)) {
      vendorEarning = Number(bill.vendorTotalEarning || bill.workerEarning) || 0;
    } else if (booking.workerPayout && booking.workerPayout > 0) {
      vendorEarning = Number(booking.workerPayout);
    } else if (booking.subTotal && booking.subTotal > 0) {
      const commissionRate = booking.workerCommissionRate || 20;
      vendorEarning = Math.round((booking.subTotal * (1 - commissionRate / 100)) * 100) / 100;
    } else {
      vendorEarning = Math.round((grandTotal * 0.8) * 100) / 100;
    }

    const companyRevenue = bill ? (Number(bill.companyRevenue) || (grandTotal - vendorEarning)) : (grandTotal - vendorEarning);

    // Update Booking Status
    booking.status = BOOKING_STATUS.COMPLETED;
    booking.workerPayout = vendorEarning;
    booking.isWorkerPaid = true;
    booking.workerPaymentStatus = 'SUCCESS';
    
    if (booking.paymentStatus === 'escrowed') {
      booking.paymentMethod = 'escrow_wallet';
      booking.paymentStatus = 'paid';
      booking.cashCollected = false;
    } else {
      booking.paymentMethod = 'cash collected'; // Standardized label
      booking.paymentStatus = PAYMENT_STATUS.COLLECTED_BY_VENDOR;
      booking.cashCollected = true;
      booking.cashCollectedBy = 'worker';
      booking.cashCollectorId = workerId;
      booking.cashCollectedAt = new Date();
    }
    
    booking.completedAt = new Date();
    booking.paymentOtp = undefined;
    await booking.save();

    // Mark bill as paid if exists
    if (bill) {
      bill.status = 'paid';
      bill.paidAt = new Date();
      await bill.save();
    }

    // Update Vendor Wallet
    const Vendor = require('../../models/Vendor');
    if (booking.vendorId) {
      const vendorDoc = await Vendor.findById(booking.vendorId).select('wallet');
      if (vendorDoc) {
        let updateQuery = {};
        let isBlocked = false;
        
        if (booking.paymentStatus === 'paid' && booking.paymentMethod === 'escrow_wallet') {
          // Escrow Logic - No dues, just earnings!
          updateQuery = {
            $inc: {
              'wallet.earnings': vendorEarning
            }
          };
          
          // Move from B2B Escrow
          const B2BCompany = require('../../models/B2BCompany');
          const B2BWallet = require('../../models/B2BWallet');
          const company = await B2BCompany.findOne({ primaryEmail: 'b2b-enterprise@appzeto.com' });
          if (company) {
             const b2bWallet = await B2BWallet.findOne({ companyId: company._id });
             if (b2bWallet) {
                b2bWallet.escrowBalance -= grandTotal;
                b2bWallet.totalSpent += grandTotal;
                await b2bWallet.save();
             }
          }
          
        } else {
          // Cash Collected Logic
          const currentDues = (vendorDoc.wallet.dues || 0) + grandTotal;
          const cashLimit = vendorDoc.wallet.cashLimit || 10000;
          const netOwed = currentDues - ((vendorDoc.wallet.earnings || 0) + vendorEarning);
          isBlocked = netOwed > cashLimit;

          updateQuery = {
            $inc: {
              'wallet.dues': grandTotal,
              'wallet.earnings': vendorEarning,
              'wallet.totalCashCollected': grandTotal
            }
          };

          if (isBlocked) {
            updateQuery.$set = {
              'wallet.isBlocked': true,
              'wallet.blockedAt': new Date(),
              'wallet.blockReason': `Cash limit exceeded. Net owed: ₹${netOwed.toFixed(2)}, Limit: ₹${cashLimit}`
            };
          }
        }

        await Vendor.findByIdAndUpdate(booking.vendorId, updateQuery);

        // Create Transactions
        const Transaction = require('../../models/Transaction');

        // 1. Cash Collected
        await Transaction.create({
          vendorId: booking.vendorId,
          bookingId: booking._id,
          workerId,
          type: 'cash_collected',
          amount: grandTotal,
          status: 'completed',
          paymentMethod: 'cash collected', // Standardized label
          description: `Cash ₹${grandTotal} collected by worker for booking #${booking.bookingNumber}`,
          metadata: {
            type: 'dues_increase',
            collectedBy: 'worker',
            billId: bill ? bill._id.toString() : null,
            grandTotal,
            vendorEarning,
            companyRevenue
          }
        });

        // 2. Earnings Credit
        if (vendorEarning > 0) {
          await Transaction.create({
            vendorId: booking.vendorId,
            bookingId: booking._id,
            type: 'earnings_credit',
            amount: vendorEarning,
            status: 'completed',
            paymentMethod: 'wallet',
            description: `Earnings ₹${vendorEarning} credited for booking #${booking.bookingNumber}`,
            metadata: {
              type: 'earnings_increase',
              billId: bill ? bill._id.toString() : null,
              serviceEarning: bill ? bill.vendorServiceEarning : vendorEarning,
              partsEarning: bill ? bill.vendorPartsEarning : 0
            }
          });
        }
      }
    } else if (booking.workerId || workerId) {
      // Independent worker wallet update
      const WorkerModel = require('../../models/Worker');
      const targetWorkerId = booking.workerId || workerId;
      const workerDoc = await WorkerModel.findById(targetWorkerId);
      if (workerDoc) {
        if (!workerDoc.wallet) {
          workerDoc.wallet = { balance: 0, totalEarnings: 0, pendingBalance: 0, withdrawnAmount: 0 };
        }
        
        // Net wallet balance deduction is companyRevenue (math: +vendorEarning - grandTotal = -companyRevenue)
        workerDoc.wallet.balance = (workerDoc.wallet.balance || 0) - companyRevenue;
        workerDoc.wallet.totalEarnings = (workerDoc.wallet.totalEarnings || 0) + vendorEarning;
        workerDoc.completedJobs = (workerDoc.completedJobs || 0) + 1;
        await workerDoc.save();

        // Create Transactions
        const Transaction = require('../../models/Transaction');

        // 1. Cash Collected
        await Transaction.create({
          workerId: targetWorkerId,
          bookingId: booking._id,
          type: 'cash_collected',
          amount: grandTotal,
          status: 'completed',
          paymentMethod: 'cash collected',
          description: `Cash ₹${grandTotal} collected by worker for booking #${booking.bookingNumber}`,
          metadata: {
            type: 'dues_increase',
            collectedBy: 'worker',
            billId: bill ? bill._id.toString() : null,
            grandTotal,
            vendorEarning,
            companyRevenue
          }
        });

        // 2. Earnings Credit
        if (vendorEarning > 0) {
          await Transaction.create({
            workerId: targetWorkerId,
            bookingId: booking._id,
            type: 'earnings_credit',
            amount: vendorEarning,
            status: 'completed',
            paymentMethod: 'wallet',
            description: `Earnings ₹${vendorEarning} credited for booking #${booking.bookingNumber}`,
            metadata: {
              type: 'earnings_increase',
              billId: bill ? bill._id.toString() : null,
              vendorEarning,
              companyRevenue
            }
          });
        }
      }
    }

    // Record platform daily earning for Admin reports & dashboards
    try {
      const { recordBookingEarning } = require('../../services/earningTrackerService');
      await recordBookingEarning({
        date: booking.completedAt || new Date(),
        totalRevenue: grandTotal,
        platformCommission: companyRevenue,
        vendorEarnings: vendorEarning,
        totalGST: bill ? (bill.totalGST || 0) : (booking.tax || 0),
        totalTDS: 0
      });
    } catch (earnErr) {
      console.warn('[EarningTracker] Non-blocking tracking error:', earnErr.message);
    }

    res.status(200).json({
      success: true,
      message: 'Cash collected and job completed',
      data: booking
    });

  } catch (error) {
    console.error('Collect cash error:', error);
    res.status(500).json({ success: false, message: 'Failed to collect cash' });
  }
};

/**
 * Add worker notes to booking
 */
const addWorkerNotes = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0]?.msg || 'Validation failed',
        errors: errors.array()
      });
    }

    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;
    const { notes, structuredNotes } = req.body;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { engineerId: workerId }
      ]
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Job not found'
      });
    }

    // Update booking notes
    if (notes) booking.workerNotes = notes;
    if (structuredNotes && typeof structuredNotes === 'object') {
      booking.structuredNotes = {
        ...(booking.structuredNotes || {}),
        ...structuredNotes
      };
      if (!booking.workerNotes) {
        booking.workerNotes = [
          booking.structuredNotes.issueFound,
          booking.structuredNotes.resolutionDetails,
          booking.structuredNotes.additionalRemarks
        ].filter(Boolean).join('\n');
      }
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Notes added successfully',
      data: booking
    });
  } catch (error) {
    console.error('Add worker notes error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to add notes. Please try again.'
    });
  }
};

/**
 * Respond to job (Accept/Reject)
 */
const respondToJob = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // 'ACCEPTED' or 'REJECTED'

    req.params.bookingId = id;
    req.userId = req.user?.id || req.user?._id || req.userId;

    const bookingResponseController = require('../workerControllers/bookingResponse.controller');

    if (status === 'ACCEPTED') {
      return bookingResponseController.acceptBooking(req, res);
    } else if (status === 'REJECTED') {
      return bookingResponseController.rejectBooking(req, res);
    } else {
      return res.status(400).json({ success: false, message: 'Invalid status response' });
    }
  } catch (error) {
    console.error('Respond job error:', error);
    res.status(500).json({ success: false, message: 'Failed to respond to job' });
  }
};

/**
 * Upload Job Media (Before/After Photos, Videos)
 */
const uploadJobMedia = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;
    const { workPhotos, progressVideos } = req.body;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { engineerId: workerId }
      ]
    });
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    if (workPhotos && Array.isArray(workPhotos)) {
      booking.workPhotos = [...(booking.workPhotos || []), ...workPhotos];
    }
    if (progressVideos && Array.isArray(progressVideos)) {
      booking.progressVideos = [...(booking.progressVideos || []), ...progressVideos];
    }

    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Media uploaded successfully',
      data: booking
    });
  } catch (error) {
    console.error('Upload job media error:', error);
    res.status(500).json({ success: false, message: 'Failed to upload media' });
  }
};

/**
 * Add Job Materials
 */
const addJobMaterials = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;
    const { materials } = req.body;

    if (!materials || !Array.isArray(materials)) {
      return res.status(400).json({ success: false, message: 'Materials array is required' });
    }

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { engineerId: workerId }
      ]
    });
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    booking.materials = [...(booking.materials || []), ...materials];
    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Materials added successfully',
      data: booking
    });
  } catch (error) {
    console.error('Add job materials error:', error);
    res.status(500).json({ success: false, message: 'Failed to add materials' });
  }
};

/**
 * Get Job Timeline
 */
const getJobTimeline = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { notifiedWorkers: workerId },
        { engineerId: workerId }
      ]
    })
      .select('assignedAt workerAcceptedAt journeyStartedAt visitedAt startedAt completedAt cancelledAt status');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    const timeline = [];
    if (booking.assignedAt) timeline.push({ title: 'Assigned', time: booking.assignedAt });
    if (booking.workerAcceptedAt) timeline.push({ title: 'Accepted', time: booking.workerAcceptedAt });
    if (booking.journeyStartedAt) timeline.push({ title: 'Journey Started', time: booking.journeyStartedAt });
    if (booking.visitedAt) timeline.push({ title: 'Arrived', time: booking.visitedAt });
    if (booking.startedAt) timeline.push({ title: 'Work Started', time: booking.startedAt });
    if (booking.completedAt) timeline.push({ title: 'Work Completed', time: booking.completedAt });
    if (booking.cancelledAt) timeline.push({ title: 'Cancelled', time: booking.cancelledAt });

    // Sort chronologically
    timeline.sort((a, b) => new Date(a.time) - new Date(b.time));

    res.status(200).json({
      success: true,
      data: timeline
    });
  } catch (error) {
    console.error('Get job timeline error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch timeline' });
  }
};

/**
 * Get Job Progress Aggregated Data
 */
const getJobProgress = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { notifiedWorkers: workerId },
        { engineerId: workerId }
      ]
    })
      .populate('userId', 'name phone email')
      .populate('serviceId', 'title')
      .populate('categoryId', 'title');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    // Build timeline for progress
    const timeline = [];
    if (booking.assignedAt) timeline.push({ status: 'Assigned', timestamp: booking.assignedAt });
    if (booking.workerAcceptedAt) timeline.push({ status: 'Accepted', timestamp: booking.workerAcceptedAt });
    if (booking.journeyStartedAt) timeline.push({ status: 'Arrived', timestamp: booking.journeyStartedAt });
    if (booking.startedAt) timeline.push({ status: 'In Progress', timestamp: booking.startedAt });
    if (booking.completedAt) timeline.push({ status: 'Completed', timestamp: booking.completedAt });

    timeline.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    res.status(200).json({
      success: true,
      data: {
        job: booking,
        timeline
      }
    });
  } catch (error) {
    console.error('Get job progress error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch job progress' });
  }
};

/**
 * Add Job Expenses
 */
const addJobExpenses = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;
    const { expenses } = req.body;

    if (!expenses || !Array.isArray(expenses)) {
      return res.status(400).json({ success: false, message: 'Expenses array is required' });
    }

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { engineerId: workerId }
      ]
    });
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    booking.expenses = [...(booking.expenses || []), ...expenses];
    await booking.save();

    res.status(200).json({
      success: true,
      message: 'Expenses added successfully',
      data: booking
    });
  } catch (error) {
    console.error('Add job expenses error:', error);
    res.status(500).json({ success: false, message: 'Failed to add expenses' });
  }
};

/**
 * Get Job Report
 */
const getJobReport = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { notifiedWorkers: workerId },
        { engineerId: workerId }
      ]
    })
      .populate('userId', 'name phone email')
      .populate('workerId', 'name phone')
      .populate('serviceId', 'title');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    res.status(200).json({
      success: true,
      data: booking
    });
  } catch (error) {
    console.error('Get job report error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch job report' });
  }
};

/**
 * Get Job Completion Details
 */
const getJobCompletionDetails = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { notifiedWorkers: workerId },
        { engineerId: workerId }
      ]
    })
      .populate('userId', 'name phone email address')
      .populate('serviceId', 'title')
      .populate('categoryId', 'title');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    const VendorBill = require('../../models/VendorBill');
    const vendorBill = await VendorBill.findOne({ bookingId: id });

    let earnedAmount = 0;
    if (vendorBill && (vendorBill.vendorTotalEarning || vendorBill.workerEarning)) {
      earnedAmount = Number(vendorBill.vendorTotalEarning || vendorBill.workerEarning) || 0;
    } else if (booking.workerPayout && booking.workerPayout > 0) {
      earnedAmount = Number(booking.workerPayout);
    } else if (booking.subTotal && booking.subTotal > 0) {
      const commissionRate = booking.workerCommissionRate || 20;
      earnedAmount = Math.round((booking.subTotal * (1 - commissionRate / 100)) * 100) / 100;
    } else if (booking.finalAmount && booking.finalAmount > 0) {
      earnedAmount = Math.round((booking.finalAmount * 0.8) * 100) / 100;
    }

    // Calculate duration
    let duration = 'N/A';
    if (booking.startedAt && booking.completedAt) {
      const diffMs = new Date(booking.completedAt) - new Date(booking.startedAt);
      const diffMins = Math.round(diffMs / 60000);
      const hours = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      duration = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    }

    res.status(200).json({
      success: true,
      data: {
        booking,
        vendorBill,
        earnedAmount,
        duration
      }
    });
  } catch (error) {
    console.error('Get job completion error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch job completion details' });
  }
};

/**
 * Share Job Report
 */
const shareJobReport = async (req, res) => {
  try {
    const workerId = req.user?.id || req.user?._id;
    const { id } = req.params;

    const booking = await Booking.findOne({
      _id: id,
      $or: [
        { workerId },
        { notifiedWorkers: workerId },
        { engineerId: workerId }
      ]
    }).populate('serviceId', 'title');

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    const shareText = `WBI Job Completed!\n\nService: ${booking.serviceName || booking.serviceId?.title}\nBooking ID: ${booking.bookingNumber}\nCompleted On: ${booking.completedAt ? new Date(booking.completedAt).toLocaleDateString() : 'N/A'}\nTotal Value: ₹${booking.finalAmount}\n\nThank you for choosing WBI!`;

    res.status(200).json({
      success: true,
      data: { shareText }
    });
  } catch (error) {
    console.error('Share job report error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate share text' });
  }
};

const acceptBroadcastJob = async (req, res) => {
  try {
    const { id } = req.params;
    req.params.bookingId = id;
    req.userId = req.user?.id || req.user?._id || req.userId;

    const bookingResponseController = require('../workerControllers/bookingResponse.controller');
    return bookingResponseController.acceptBooking(req, res);
  } catch (error) {
    console.error('Accept broadcast job error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to accept job. Please try again.'
    });
  }
};

module.exports = {
  acceptBroadcastJob,
  getAssignedJobs,
  getJobById,
  updateJobStatus,
  startJob,
  completeJob,
  addWorkerNotes,
  verifyVisit,
  workerReachedLocation,
  collectCash,
  respondToJob,
  uploadJobMedia,
  addJobMaterials,
  getJobTimeline,
  getJobProgress,
  addJobExpenses,
  getJobReport,
  getJobCompletionDetails,
  shareJobReport
};
