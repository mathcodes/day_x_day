import { cookies } from '../lib/auth.js';
import { createUser, verifyUser, createSession, endSession } from '../lib/users.js';

// POST {email, password, mode: 'signup' | 'login'} signs you in (creating the account on signup).
// DELETE signs you out.
const cookie = (v, age) => `dbd_session=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'DELETE') {
      await endSession(cookies(req).dbd_session);
      res.setHeader('Set-Cookie', cookie('', 0));
      return res.status(204).end();
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
    const { email = '', password = '', mode = 'login' } = req.body || {};
    let user;
    if (mode === 'signup') {
      user = await createUser(email, password);
    } else {
      user = await verifyUser(email, password);
      if (!user) return res.status(401).json({ error: 'Wrong email or password.' });
    }
    const s = await createSession(user);
    res.setHeader('Set-Cookie', cookie(s.token, s.maxAge));
    return res.status(204).end();
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }
}
