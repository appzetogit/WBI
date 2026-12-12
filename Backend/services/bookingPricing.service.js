/**
 * Server-side pricing for customer bookings (POST /api/users/bookings).
 *
 * Nothing about money is read from the request: unit prices come from the
 * service catalogue, charges from Settings and free items from the user's plan.
 * The totals follow the same rules as the checkout screen, so the customer is
 * charged what they were shown.
 */
const UserService = require('../models/UserService');
const Brand = require('../models/Brand');
const Cart = require('../models/Cart');
const Settings = require('../models/Settings');
const Plan = require('../models/Plan');
const { resolveServiceUnitPrice, lineTotal } = require('../utils/cartPricing.util');

// Defaults the checkout screen uses when no setting is stored
const DEFAULT_VISITING_CHARGE = 29;
const DEFAULT_GST_PERCENT = 18;

const pricingError = (message) => Object.assign(new Error(message), { status: 400 });

const STALE_CART = 'Your cart has changed. Please refresh it and try again.';

/**
 * Work out which catalogue service each requested line refers to. The app sends
 * only a title and brand per line, so they are matched against the saved cart.
 */
const resolveLines = async ({ userId, serviceId, bookedItems }) => {
  const requested = Array.isArray(bookedItems) && bookedItems.length > 0 ? bookedItems : [null];
  const cart = await Cart.findOne({ userId }).select('items').lean();

  const lines = requested.map((item) => {
    const title = item?.card?.title || item?.title;
    const brand = item?.brandName || item?.sectionTitle || item?.brand || '';
    const inCart = item && cart?.items?.find((c) =>
      c.serviceId &&
      (c.card?.title === title || c.title === title) &&
      (c.sectionTitle || '') === brand
    );
    // A single line can always be priced from the booking's own service
    const id = inCart?.serviceId || (requested.length === 1 ? serviceId : null);
    if (!id) throw pricingError(STALE_CART);
    return { item, serviceId: String(id), quantity: Math.max(1, parseInt(item?.quantity, 10) || 1) };
  });

  if (!lines.some((line) => line.serviceId === String(serviceId))) throw pricingError(STALE_CART);

  const services = await UserService.find({ _id: { $in: lines.map((l) => l.serviceId) } }).lean();
  const byId = new Map(services.map((s) => [String(s._id), s]));

  return lines.map((line) => {
    const service = byId.get(line.serviceId);
    const unitPrice = resolveServiceUnitPrice(service);
    if (unitPrice === null) throw pricingError('A service in your cart is no longer available.');
    return { ...line, service, unitPrice, total: lineTotal(unitPrice, line.quantity) };
  });
};

const findActivePlan = async (user) => {
  const { isActive, expiry, name } = user.plans || {};
  if (!isActive || (expiry && new Date(expiry) < new Date())) return null;
  return Plan.findOne({ name }).lean();
};

const isCoveredByPlan = async (plan, service) => {
  if (!plan) return false;
  if ((plan.freeServices || []).some((id) => String(id) === String(service._id))) return true;

  let categoryIds = [service.categoryId];
  if (!service.categoryId) {
    const brand = await Brand.findById(service.brandId).select('categoryId categoryIds').lean();
    categoryIds = [brand?.categoryId, ...(brand?.categoryIds || [])];
  }
  const free = new Set((plan.freeCategories || []).map(String));
  return categoryIds.some((id) => id && free.has(String(id)));
};

const priceBooking = async ({ user, serviceId, bookedItems }) => {
  const lines = await resolveLines({ userId: user._id, serviceId, bookedItems });
  const [plan, settings] = await Promise.all([
    findActivePlan(user),
    Settings.findOne({ type: 'global' }).select('visitedCharges serviceGstPercentage').lean()
  ]);

  let basePrice = 0;
  let discount = 0;
  for (const line of lines) {
    basePrice += line.total;
    if (await isCoveredByPlan(plan, line.service)) discount += line.total;
  }

  const payable = basePrice - discount;
  const tax = Math.round((payable * (settings?.serviceGstPercentage || DEFAULT_GST_PERCENT)) / 100);
  const visitingCharges = payable === 0 ? 0 : settings?.visitedCharges || DEFAULT_VISITING_CHARGE;

  return {
    lines,
    basePrice,
    discount,
    tax,
    visitingCharges,
    total: payable + tax + visitingCharges,
    planCovered: discount > 0 && payable === 0
  };
};

module.exports = { priceBooking };
