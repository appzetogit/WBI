const bookingOfferResponse = require('../../services/bookingOfferResponse.service');

exports.acceptBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const actorId = req.userId || (req.user && (req.user.id || req.user._id));
    const actorRole = String(req.userRole || '').toUpperCase() === 'ENGINEER' ? 'engineer' : 'worker';
    const offerId = req.body?.offerId || req.query?.offerId || null;

    const result = await bookingOfferResponse.acceptOffer({
      bookingId,
      actorRole,
      actorId,
      offerId
    });

    if (!result.ok) {
      return res.status(result.statusCode || 400).json({
        success: false,
        message: result.message
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Booking accepted successfully',
      booking: result.booking
    });
  } catch (error) {
    console.error('Error accepting booking:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.rejectBooking = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const actorId = req.userId || (req.user && (req.user.id || req.user._id));
    const actorRole = String(req.userRole || '').toUpperCase() === 'ENGINEER' ? 'engineer' : 'worker';
    const offerId = req.body?.offerId || req.query?.offerId || null;
    const reason = req.body?.reason || 'rejected_by_target';

    const result = await bookingOfferResponse.rejectOffer({
      bookingId,
      actorRole,
      actorId,
      offerId,
      reason
    });

    if (!result.ok) {
      return res.status(result.statusCode || 400).json({
        success: false,
        message: result.message
      });
    }

    return res.status(200).json({ success: true, message: 'Booking rejected' });
  } catch (error) {
    console.error('Error rejecting booking:', error);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};
