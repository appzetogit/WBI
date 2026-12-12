const express = require('express');
const mongoose = require('mongoose');
const Banner = require('../../models/Banner');

const router = express.Router();

// Counts a tap on a banner in the customer app. The global API rate limit applies.
router.post('/:id/tap', async (req, res) => {
  try {
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      await Banner.updateOne({ _id: req.params.id, isDeleted: { $ne: true } }, { $inc: { taps: 1 } });
    }
    res.status(204).end();
  } catch (error) {
    console.error('Banner tap count failed:', error.message);
    res.status(500).end();
  }
});

module.exports = router;
