import { currentUser, readerUser } from '../lib/auth.js';
import { getState, putState } from '../lib/store.js';
import { localNow } from '../lib/time.js';

// GET: your full record (signed in), or a read-only view with ?token=READ_TOKEN
// PUT: {state, rev} from the dashboard; 409 if something else saved first
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const owner = await currentUser(req);
      const user = owner || (await readerUser(req));
      if (!user) return res.status(401).json({ error: 'Sign in first.' });
      const state = await getState(user.id);
      const body = { now: localNow(state.settings.tz), state };
      // The owner's dashboard gets their read-only token so it can build a view-only link.
      if (owner) { body.readToken = owner.readToken; body.email = owner.email; }
      return res.json(body);
    }
    if (req.method === 'PUT') {
      const user = await currentUser(req);
      if (!user) return res.status(401).json({ error: 'Sign in first.' });
      const { state, rev } = req.body || {};
      if (!state || !Array.isArray(state.commitments) || !state.settings || typeof state.log !== 'object') {
        return res.status(400).json({ error: 'Malformed state.' });
      }
      const r = await putState(user.id, state, Number(rev) || 0);
      if (!r.ok) return res.status(409).json({ error: 'Changed elsewhere. Reloaded the latest.', state: r.state });
      return res.json({ state: r.state });
    }
    return res.status(405).json({ error: 'Use GET or PUT.' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
