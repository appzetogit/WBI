/**
 * Manual wallet changes by an admin, for every kind of wallet.
 *
 *   incentive  money added to the wallet
 *   penalty    money taken from the wallet (vendors: added to what they owe)
 *   payout     money already paid outside the app, so the wallet goes down
 *
 * Each change moves the balance and writes its history row in one database
 * transaction. `requestId` makes a repeated click harmless. No balance is ever
 * taken below zero.
 */
const mongoose = require('mongoose');
const Transaction = require('../models/Transaction');
const Withdrawal = require('../models/Withdrawal');
const B2BWallet = require('../models/B2BWallet');
const B2BWalletTransaction = require('../models/B2BWalletTransaction');
const walletLedger = require('./b2bWalletLedger.service');
const { TXN_OPTS } = require('../utils/txnOptions');

const ACTIONS = ['incentive', 'penalty', 'payout'];
const MAX_AMOUNT = 500000;

// `credit`, `penalty` and `withdrawal` are the history types the apps and the
// earnings summaries already understand.
const TXN_TYPE = { incentive: 'credit', penalty: 'penalty', payout: 'withdrawal' };
const LABEL = { incentive: 'Incentive', penalty: 'Penalty', payout: 'Payout' };

const OWNERS = {
  worker: { model: 'Worker', key: 'workerId', select: 'name phone wallet' },
  engineer: { model: 'Engineer', key: 'engineerId', select: 'name phone wallet' },
  vendor: { model: 'Vendor', key: 'vendorId', select: 'name businessName phone wallet' },
  customer: { model: 'User', key: 'userId', select: 'name phone wallet' },
  b2b: { model: 'B2BCompany', select: 'companyName phone' }
};

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const modelFor = (type) => require(`../models/${OWNERS[type].model}`);

const assertType = (type) => {
  if (!Object.prototype.hasOwnProperty.call(OWNERS, type)) throw fail('Unknown wallet type', 404);
};

const balancesOf = (type, owner, b2bWallet) => {
  if (type === 'vendor') return { balance: round2(owner.wallet?.earnings), dues: round2(owner.wallet?.dues) };
  if (type === 'b2b') return { balance: round2(b2bWallet?.balance), reserved: round2(b2bWallet?.escrowBalance) };
  return { balance: round2(owner.wallet?.balance) };
};

const describe = (type, owner, b2bWallet) => ({
  id: String(owner._id),
  name: owner.businessName || owner.companyName || owner.name || 'Unnamed',
  phone: owner.phone || '',
  ...balancesOf(type, owner, b2bWallet)
});

const listWallets = async ({ type, search = '', page = 1, limit = 20 }) => {
  assertType(type);
  const Model = modelFor(type);
  const size = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const current = Math.max(parseInt(page, 10) || 1, 1);

  const query = {};
  const text = String(search).trim().slice(0, 60);
  if (text) {
    const pattern = new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    query.$or = ['name', 'businessName', 'companyName', 'phone', 'email'].filter((f) => Model.schema.path(f))
      .map((field) => ({ [field]: pattern }));
  }

  const [owners, total] = await Promise.all([
    Model.find(query).select(OWNERS[type].select).sort({ createdAt: -1 }).skip((current - 1) * size).limit(size).lean(),
    Model.countDocuments(query)
  ]);
  const wallets = type === 'b2b'
    ? await B2BWallet.find({ companyId: { $in: owners.map((o) => o._id) } }).lean()
    : [];
  const walletByCompany = new Map(wallets.map((w) => [String(w.companyId), w]));

  return {
    rows: owners.map((o) => describe(type, o, walletByCompany.get(String(o._id)))),
    pagination: { page: current, pages: Math.max(Math.ceil(total / size), 1), total }
  };
};

const findOwner = async (type, id) => {
  assertType(type);
  if (!mongoose.Types.ObjectId.isValid(id)) throw fail('Invalid id');
  const owner = await modelFor(type).findById(id).select(OWNERS[type].select).lean();
  if (!owner) throw fail('Not found', 404);
  return owner;
};

const getWallet = async ({ type, id, page = 1, limit = 20 }) => {
  const owner = await findOwner(type, id);
  const size = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const current = Math.max(parseInt(page, 10) || 1, 1);
  const pageOf = (Model, filter) => Promise.all([
    Model.find(filter).sort({ createdAt: -1, _id: -1 }).skip((current - 1) * size).limit(size).lean(),
    Model.countDocuments(filter)
  ]);
  const paging = (total) => ({ page: current, limit: size, total, pages: Math.ceil(total / size) });

  if (type === 'b2b') {
    const [wallet, [rows, total]] = await Promise.all([
      B2BWallet.findOne({ companyId: id }).lean(),
      pageOf(B2BWalletTransaction, { companyId: id })
    ]);
    return {
      ...describe(type, owner, wallet),
      pagination: paging(total),
      history: rows.map((r) => ({
        id: String(r._id),
        at: r.createdAt,
        type: r.type,
        amount: r.availableDelta ?? r.amount,
        note: r.remark || ''
      }))
    };
  }

  const [rows, total] = await pageOf(Transaction, { [OWNERS[type].key]: id });
  return {
    ...describe(type, owner),
    pagination: paging(total),
    history: rows.map((r) => ({
      id: String(r._id),
      at: r.createdAt,
      type: r.type,
      amount: r.amount,
      note: r.description || ''
    }))
  };
};

/** Which stored field an action moves, and by how much. */
const movement = (type, action, amount) => {
  if (type === 'vendor') {
    if (action === 'incentive') return { field: 'earnings', delta: amount };
    if (action === 'penalty') return { field: 'dues', delta: amount };
    return { field: 'earnings', delta: -amount, also: 'totalWithdrawn' };
  }
  if (action === 'incentive') {
    return { field: 'balance', delta: amount, also: type === 'customer' ? null : 'totalEarnings' };
  }
  return { field: 'balance', delta: -amount, also: action === 'payout' && type !== 'customer' ? 'withdrawnAmount' : null };
};

const adjustB2B = async ({ id, action, amount, reason, requestId, actor }) => {
  const result = await walletLedger.postEntry({
    companyId: id,
    ledgerType: action === 'payout' ? 'PAYOUT' : 'ADJUSTMENT',
    amount: action === 'penalty' ? -amount : amount,
    reason: `${LABEL[action]}: ${reason}`,
    remark: `${LABEL[action]}: ${reason}`,
    actor,
    idempotencyKey: `admin-wallet:${id}:${requestId}`,
    allowCredit: false
  });
  return { replayed: Boolean(result.replayed) };
};

const adjustStored = async ({ type, id, action, amount, reason, requestId, actor }) => {
  const Model = modelFor(type);
  const { key } = OWNERS[type];
  const move = movement(type, action, amount);
  const path = `wallet.${move.field}`;
  let replayed = false;

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      // A retry after a write conflict lands here again and sees the first write
      replayed = Boolean(await Transaction.exists({ [key]: id, 'metadata.requestId': requestId }).session(session));
      if (replayed) return;

      const filter = { _id: id };
      if (move.delta < 0) {
        let held = 0;
        // Vendor withdrawal requests do not move money until they are approved
        if (type === 'vendor') {
          const pending = await Withdrawal.find({ vendorId: id, status: 'pending' }).select('amount').session(session).lean();
          held = pending.reduce((sum, w) => sum + w.amount, 0);
        }
        filter[path] = { $gte: round2(amount + held) };
      }

      const set = { [path]: { $round: [{ $add: [{ $ifNull: [`$${path}`, 0] }, move.delta] }, 2] } };
      if (move.also) {
        set[`wallet.${move.also}`] = { $round: [{ $add: [{ $ifNull: [`$wallet.${move.also}`, 0] }, amount] }, 2] };
      }
      const updated = await Model.findOneAndUpdate(filter, [{ $set: set }], { new: true, session, projection: { wallet: 1 } }).lean();
      if (!updated) throw fail('Not enough balance for this deduction');

      const after = round2(updated.wallet[move.field]);
      await Transaction.create([{
        [key]: id,
        type: TXN_TYPE[action],
        amount,
        status: 'completed',
        paymentMethod: action === 'payout' ? 'bank_transfer' : 'system',
        description: `${LABEL[action]}: ${reason}`,
        balanceBefore: round2(after - move.delta),
        balanceAfter: after,
        metadata: { source: 'admin_wallet', action, field: move.field, requestId, adminId: String(actor.actorId || '') }
      }], { session });
    }, TXN_OPTS);
  } finally {
    await session.endSession();
  }
  return { replayed };
};

const adjustWallet = async ({ type, id, action, amount, reason, requestId, actor }) => {
  await findOwner(type, id);
  if (!ACTIONS.includes(action)) throw fail('Choose incentive, penalty or payout');

  const value = round2(amount);
  if (!Number.isFinite(Number(amount)) || value <= 0) throw fail('Enter an amount above zero');
  if (value > MAX_AMOUNT) throw fail(`One change cannot be more than ₹${MAX_AMOUNT}`);

  const why = String(reason || '').trim().slice(0, 300);
  if (!why) throw fail('A reason is required');
  if (!/^[\w-]{8,64}$/.test(String(requestId || ''))) throw fail('requestId is required');

  const args = { type, id, action, amount: value, reason: why, requestId: String(requestId), actor };
  const { replayed } = type === 'b2b' ? await adjustB2B(args) : await adjustStored(args);
  return { replayed, wallet: await getWallet({ type, id }) };
};

module.exports = { listWallets, getWallet, adjustWallet };
