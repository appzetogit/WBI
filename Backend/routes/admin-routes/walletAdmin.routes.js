/**
 * Mounted at /api/admin/wallets. Authentication, permissions (wallet.read /
 * wallet.manage) and audit logging come from middleware/adminAccess.js.
 */
const express = require('express');
const wallets = require('../../services/adminWallet.service');

const router = express.Router();

const handle = (work) => async (req, res) => {
  try {
    res.json({ success: true, data: await work(req) });
  } catch (error) {
    const status = error.status || 500;
    if (status >= 500) console.error('[AdminWallet]', error);
    res.status(status).json({ success: false, message: status >= 500 ? 'Wallet request failed' : error.message });
  }
};

router.get('/', handle((req) => wallets.listWallets(req.query)));
router.get('/:type/:id', handle((req) => wallets.getWallet({ ...req.params, page: req.query.page, limit: req.query.limit })));
router.post('/:type/:id/adjust', handle((req) => {
  const { action, amount, reason, requestId } = req.body;
  return wallets.adjustWallet({
    ...req.params,
    action,
    amount,
    reason,
    requestId,
    actor: { actorId: req.user?._id || req.userId, role: 'admin', name: req.user?.name || '' }
  });
}));

module.exports = router;
