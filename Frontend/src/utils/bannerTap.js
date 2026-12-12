import api from '../services/api';

const KEY = 'bannerTap';
// A booking made this soon after a tap is counted for that banner
const WINDOW_MS = 60 * 60 * 1000;

export const recordBannerTap = (id) => {
  if (!id) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ id, at: Date.now() }));
  } catch { /* counting must never block the tap */ }
  api.post(`/public/banners/${id}/tap`).catch(() => {});
};

export const recentBannerId = () => {
  try {
    const tap = JSON.parse(sessionStorage.getItem(KEY));
    return tap && Date.now() - tap.at < WINDOW_MS ? tap.id : null;
  } catch {
    return null;
  }
};
