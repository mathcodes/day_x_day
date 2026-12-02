import { isCron, currentUser } from '../lib/auth.js';
import { getState } from '../lib/store.js';
import { listUsers, getUserByEmail } from '../lib/users.js';
import { redis } from '../lib/redis.js';
import { sendCheckpoint } from '../lib/email.js';
import { SLOTS, localNow, toMins } from '../lib/time.js';

const WINDOW = 180; // a checkpoint email can still go out up to 3 hours late (scheduler delays)

// Called every 30 minutes by the scheduler. Sends each user's checkpoint emails once per day.
// A signed-in user can force a test send to themselves: POST /api/cron?force=morning
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const owner = await currentUser(req);
    if (!isCron(req) && !owner) return res.status(401).json({ error: 'Unauthorized.' });
    const force = owner && SLOTS.includes(req.query.force) ? req.query.force : null;

    const users = owner && !isCron(req) ? [owner] : (await Promise.all((await listUsers()).map(getUserByEmail))).filter(Boolean);
    const results = [];
    for (const user of users) {
      try {
        const state = await getState(user.id);
        const now = localNow(state.settings.tz);
        for (const slot of SLOTS) {
          if (force && slot !== force) continue;
          if (!force) {
            const due = toMins(state.settings.checkpoints[slot]);
            if (now.mins < due || now.mins > due + WINDOW) continue;
            // Once-per-day guard
            const claimed = await redis('SET', `dbd:sent:${user.id}:${now.key}:${slot}`, '1', 'NX', 'EX', '172800');
            if (claimed !== 'OK') continue;
          }
          results.push({ user: user.email, slot, ...(await sendCheckpoint(state, slot, now, { force: !!force, user })) });
        }
      } catch (e) {
        results.push({ user: user.email, error: e.message });
      }
    }
    return res.json({ results });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
