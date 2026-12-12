/**
 * Remembers the page a signed-out customer was trying to open, so that signing
 * in or signing up takes them there.
 */
const KEY = 'returnTo';
const MAX_AGE_MS = 30 * 60 * 1000;

const isCustomerPage = (path) =>
  typeof path === 'string' && /^\/user(\/|\?|$)/.test(path) && !/^\/user\/(login|signup|forgot-password)/.test(path);

export const rememberReturnTo = ({ pathname, search = '', hash = '' }) => {
  if (!isCustomerPage(pathname)) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ path: `${pathname}${search}${hash}`, at: Date.now() }));
  } catch { /* storage blocked: the customer lands on home as before */ }
};

/**
 * Where to go after signing in. Reading does not forget it: the login page can
 * redirect more than once while it closes. It is forgotten on arrival.
 */
export const returnToPath = (fallback = '/user') => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved && Date.now() - saved.at < MAX_AGE_MS && isCustomerPage(saved.path)) return saved.path;
  } catch { /* nothing usable saved */ }
  return fallback;
};

export const forgetReturnTo = ({ pathname, search = '', hash = '' }) => {
  if (returnToPath(null) !== `${pathname}${search}${hash}`) return;
  try {
    sessionStorage.removeItem(KEY);
  } catch { /* it expires on its own */ }
};

/** The server may send other roles to their own dashboard; that still wins. */
export const afterLogin = (serverPath) =>
  (serverPath && !/^\/user(\/|$)/.test(serverPath) ? serverPath : returnToPath(serverPath || '/user'));
