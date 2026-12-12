/**
 * Where a banner leads: { path } inside the app, { external } for a website,
 * or null when a tap should do nothing.
 * The value is a service or category slug, a URL, or an app path.
 */
export const bannerLink = ({ redirectType, redirectValue } = {}) => {
  const value = String(redirectValue || '').trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return { external: value };
  if (value.startsWith('/')) return { path: value };
  if (redirectType === 'external') return { external: `https://${value}` };
  if (redirectType === 'service') return { path: `/user/service/${value}` };
  if (redirectType === 'category') return { path: `/user/categories/${value}` };
  return null;
};

/** A link to one priced item on a service's price list. */
export const itemPath = (slug, itemId) => `/user/service/${slug}/packages?item=${itemId}`;

export const parseItemPath = (value) => {
  const match = /^\/user\/service\/([^/?]+)\/packages\?item=([^&]+)$/.exec(String(value || ''));
  return match ? { slug: match[1], itemId: match[2] } : null;
};
