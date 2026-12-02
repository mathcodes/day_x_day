// Accounts, sessions and read tokens, all stored in Blob through the redis() adapter.
// Passwords are hashed with scrypt; sessions and read tokens are random strings.
import crypto from 'node:crypto';
import { redis } from './redis.js';

const SESSION_DAYS = 90;
const rand = (n = 32) => crypto.randomBytes(n).toString('base64url');
const normEmail = (e) => String(e || '').trim().toLowerCase();
const userKey = (email) => `user:${normEmail(email)}`;

function hash(password, salt = rand(16)) {
  const h = crypto.scryptSync(String(password), salt, 64).toString('base64url');
  return `scrypt$${salt}$${h}`;
}
function check(password, stored) {
  const [, salt, h] = String(stored).split('$');
  if (!salt || !h) return false;
  const a = Buffer.from(hash(password, salt).split('$')[2]);
  const b = Buffer.from(h);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function getJSON(key) { const v = await redis('GET', key); return v ? JSON.parse(v) : null; }
const setJSON = (key, obj, ...opts) => redis('SET', key, JSON.stringify(obj), ...opts);

export async function getUserByEmail(email) { return getJSON(userKey(email)); }

// The list of user emails, used by the scheduler to send each user's checkpoint emails.
export async function listUsers() { return (await getJSON('users:index')) || []; }

export async function createUser(email, password) {
  email = normEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email.');
  if (String(password || '').length < 8) throw new Error('Use a password of 8 or more characters.');
  if (await getUserByEmail(email)) throw new Error('That email already has an account. Sign in instead.');
  const user = { id: rand(12), email, pw: hash(password), readToken: rand(32), created: new Date().toISOString() };
  await setJSON(userKey(email), user);
  await setJSON(`readtoken:${user.readToken}`, { email });
  const idx = await listUsers();
  if (!idx.includes(email)) { idx.push(email); await setJSON('users:index', idx); }
  return user;
}

export async function verifyUser(email, password) {
  const user = await getUserByEmail(email);
  return user && check(password, user.pw) ? user : null;
}

export async function createSession(user) {
  const token = rand(32);
  await setJSON(`session:${token}`, { email: user.email }, 'EX', String(SESSION_DAYS * 86400));
  return { token, maxAge: SESSION_DAYS * 86400 };
}
export async function endSession(token) {
  if (token) await redis('DEL', `session:${token}`);
}
export async function userFromSession(token) {
  if (!token || !/^[\w-]{20,}$/.test(token)) return null;
  const s = await getJSON(`session:${token}`);
  return s ? getUserByEmail(s.email) : null;
}
export async function userFromReadToken(token) {
  if (!token || !/^[\w-]{20,}$/.test(token)) return null;
  const r = await getJSON(`readtoken:${token}`);
  return r ? getUserByEmail(r.email) : null;
}
