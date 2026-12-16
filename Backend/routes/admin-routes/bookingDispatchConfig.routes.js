const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middleware/authMiddleware');
const { isAdmin } = require('../../middleware/roleMiddleware');
const ctrl = require('../../controllers/adminControllers/bookingDispatchConfigController');

router.get('/', authenticate, isAdmin, ctrl.getConfigs);
router.put('/default', authenticate, isAdmin, ctrl.upsertGlobalConfig);
router.put('/service/:serviceId', authenticate, isAdmin, ctrl.upsertServiceConfig);
router.delete('/service/:serviceId', authenticate, isAdmin, ctrl.deleteServiceConfig);
router.get('/bookings/:bookingId/candidates', authenticate, isAdmin, ctrl.getDispatchCandidates);
router.post('/bookings/:bookingId/dispatch', authenticate, isAdmin, ctrl.manualDispatchBooking);
router.patch('/partner-radius/:roleType/:id', authenticate, isAdmin, ctrl.updatePartnerRadius);

module.exports = router;
