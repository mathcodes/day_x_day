import { safeEqual } from './sign.js';
import { userFromSession, userFromReadToken } from './users.js';

export function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > -1) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
// The signed-in user (from the session cookie), or null
export function currentUser(req) {
  return userFromSession(cookies(req).dbd_session);
}
// A read-only viewer (Claude or a view-only link) using ?token=; returns that user, or null
export function readerUser(req) {
  return userFromReadToken(req.query?.token);
}
// The scheduler (GitHub Actions or Vercel Cron)
export function isCron(req) {
  const h = req.headers.authorization || '';
  return !!process.env.CRON_SECRET && safeEqual(h, `Bearer ${process.env.CRON_SECRET}`);
}
