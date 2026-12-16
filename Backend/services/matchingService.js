const orchestrator = require('./bookingDispatchOrchestrator');

/**
 * Legacy adapter: delegates all matching to the unified BookingDispatchOrchestrator
 * so BookingAssignmentConfig toggles and atomic offer locking are always respected.
 */
class MatchingService {
  async startMatching(bookingId) {
    try {
      return await orchestrator.startDispatch(bookingId);
    } catch (error) {
      console.error('[MatchingService] Error starting dispatch:', error);
    }
  }

  async continueMatching(bookingId, offerId = null) {
    try {
      return await orchestrator.continueAfterReject(bookingId, offerId);
    } catch (error) {
      console.error('[MatchingService] Error continuing dispatch:', error);
    }
  }
}

module.exports = new MatchingService();
