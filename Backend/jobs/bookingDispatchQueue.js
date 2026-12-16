const { Worker } = require('bullmq');
const { redisConnection } = require('./queueSetup');

/**
 * Delegates queued auto-escalation jobs to the single BookingDispatchOrchestrator
 * so legacy queue jobs never bypass Admin Booking Dispatch Settings.
 */
const bookingDispatchWorker = new Worker('booking-dispatch', async (job) => {
  const { bookingId } = job.data || {};
  if (!bookingId) return;
  console.log(`[bookingDispatchWorker] Routing booking ${bookingId} through BookingDispatchOrchestrator`);
  try {
    const orchestrator = require('../services/bookingDispatchOrchestrator');
    await orchestrator.startDispatch(bookingId, { bypassAdminGate: true });
  } catch (err) {
    console.error(`[bookingDispatchWorker] Error dispatching booking ${bookingId}:`, err);
  }
}, { connection: redisConnection });

bookingDispatchWorker.on('failed', (job, err) => {
  console.error(`[bookingDispatchWorker] Job ${job?.id} failed:`, err.message);
});

module.exports = bookingDispatchWorker;
