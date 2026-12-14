// Remembers the choices of an unfinished one-time booking, so going back (or
// refreshing) does not lose them. Lasts until the booking is made or the app closes.
const PREFIX = 'booking:';
const CURRENT = `${PREFIX}current`;

export const recall = (service, step) => {
  try {
    return JSON.parse(sessionStorage.getItem(`${PREFIX}${service}:${step}`)) || {};
  } catch {
    return {};
  }
};

export const remember = (service, step, choices) => {
  sessionStorage.setItem(`${PREFIX}${service}:${step}`, JSON.stringify(choices));
};

// The later steps only know the draft id, so they ask which service is being booked
export const setBookingService = (service) => sessionStorage.setItem(CURRENT, service);
export const bookingService = () => sessionStorage.getItem(CURRENT) || 'unknown';

// Once one service is booked, the others in the cart keep what was filled in
export const forgetService = (service) => {
  Object.keys(sessionStorage)
    .filter((key) => key.startsWith(`${PREFIX}${service}:`))
    .forEach((key) => sessionStorage.removeItem(key));
};
