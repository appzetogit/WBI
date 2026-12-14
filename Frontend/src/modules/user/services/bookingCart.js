// The booking cart: each service with the items added under it, booked one at a
// time. Kept on this phone, so it is still there after closing the app.
import { useMemo, useSyncExternalStore } from 'react';
import api from '../../../services/api';
import { recentBannerId } from '../../../utils/bannerTap';
import { setBookingService } from './bookingMemory';

const KEY = 'bookingCart';
const CHANGED = 'booking-cart-changed';

const currentUser = () => {
  try {
    const user = JSON.parse(localStorage.getItem('userData')) || {};
    return user._id || user.id || null;
  } catch {
    return null;
  }
};

// Someone else signing in on the same phone must not see this cart
const parse = (raw) => {
  try {
    const stored = JSON.parse(raw);
    if (!stored || stored.userId !== currentUser()) return [];
    return stored.carts || [stored]; // a cart saved before there could be several
  } catch {
    return [];
  }
};

export const getCarts = () => parse(localStorage.getItem(KEY));
export const getCart = (slug) => getCarts().find((c) => c.slug === slug) || null;

const write = (carts) => {
  if (carts.length) localStorage.setItem(KEY, JSON.stringify({ userId: currentUser(), carts }));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(CHANGED));
};

// Adds or updates one service, keeping its place in the list; no items removes it
export const saveCart = (cart) => {
  const carts = getCarts();
  const at = carts.findIndex((c) => c.slug === cart.slug);
  if (cart.items.length === 0) write(carts.filter((c) => c.slug !== cart.slug));
  else if (at === -1) write([...carts, cart]);
  else write(carts.map((c, i) => (i === at ? cart : c)));
};

export const removeCart = (slug) => write(getCarts().filter((c) => c.slug !== slug));

export const itemsTotal = (cart) => (cart?.items || []).reduce((sum, i) => sum + i.price * i.qty, 0);
export const itemCount = (cart) => (cart?.items || []).reduce((sum, i) => sum + i.qty, 0);

const subscribe = (onChange) => {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener('storage', onChange);
  };
};

export const useBookingCarts = () => {
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY));
  return useMemo(() => parse(raw), [raw]);
};

export const packagesPath = (cart) => {
  const query = new URLSearchParams(
    Object.entries({ brandId: cart.brandId, issueIds: cart.issueIds, customIssueText: cart.customIssueText })
      .filter(([, value]) => value)
  ).toString();
  return `/user/service/${cart.slug}/packages${query ? `?${query}` : ''}`;
};

// Turns the cart into the server draft that the address and review screens use
export const createDraft = async (cart) => {
  const total = itemsTotal(cart);
  const res = await api.post('/users/one-time-bookings/draft', {
    serviceId: cart.serviceId,
    brandId: cart.brandId && cart.brandId !== 'other' ? cart.brandId : null,
    issueIds: cart.issueIds ? cart.issueIds.split(',') : [],
    packageIds: cart.items.map((i) => i.id),
    quantities: Object.fromEntries(cart.items.map((i) => [i.id, i.qty])),
    priceSnapshot: { packageTotal: total, finalAmount: total, itemCount: cart.items.length },
    customIssueText: cart.customIssueText,
    sourceBannerId: recentBannerId()
  });
  if (!res.data.success) throw new Error(res.data.message || 'Failed to save your booking');
  setBookingService(cart.slug);
  return res.data.data._id;
};
