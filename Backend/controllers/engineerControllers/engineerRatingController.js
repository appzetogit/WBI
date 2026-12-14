const Booking = require('../../models/Booking');
const Review = require('../../models/Review');
const EngineerRating = require('../../models/EngineerRating');

/**
 * GET /api/engineers/ratings
 * Reviews this engineer received: from customers on their bookings and from
 * companies on B2B jobs.
 */
// The same statuses the public site shows.
const VISIBLE_REVIEW_STATUSES = ['approved', 'active'];

const getMyRatings = async (req, res) => {
  try {
    const engineerId = req.user.id;
    const [bookings, companyRatings] = await Promise.all([
      Booking.find({ $or: [{ workerId: engineerId }, { engineerId }], rating: { $ne: null } })
        .select('rating review reviewedAt updatedAt serviceName userId')
        .populate('userId', 'name')
        .lean(),
      EngineerRating.find({ engineerId })
        .select('averageRating reviewText createdAt companyId jobId')
        .populate('companyId', 'companyName')
        .populate('jobId', 'service')
        .lean()
    ]);

    // Moderation changes the Review document, not the booking. A booking whose
    // review is pending, rejected, hidden or deleted is left out. Older ratings
    // have no Review document and were never moderated.
    const moderated = await Review.find({
      bookingId: { $in: bookings.map((b) => b._id) },
      status: { $nin: VISIBLE_REVIEW_STATUSES }
    }).select('bookingId').lean();
    const withheld = new Set(moderated.map((r) => String(r.bookingId)));

    const reviews = [
      ...bookings.filter((b) => !withheld.has(String(b._id))).map((b) => ({
        id: b._id,
        rating: b.rating,
        text: b.review || '',
        from: b.userId?.name || 'Customer',
        service: b.serviceName || 'Service',
        date: b.reviewedAt || b.updatedAt
      })),
      ...companyRatings.map((r) => ({
        id: r._id,
        rating: r.averageRating,
        text: r.reviewText || '',
        from: r.companyId?.companyName || 'Company',
        service: r.jobId?.service || 'B2B job',
        date: r.createdAt
      }))
    ].sort((a, b) => new Date(b.date) - new Date(a.date));

    const total = reviews.length;
    const average = total ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / total) * 10) / 10 : 0;

    res.status(200).json({ success: true, data: { average, total, reviews: reviews.slice(0, 100) } });
  } catch (error) {
    console.error('[getMyRatings]', error);
    res.status(500).json({ success: false, message: 'Failed to fetch ratings' });
  }
};

module.exports = { getMyRatings };
