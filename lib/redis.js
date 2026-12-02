// Minimal Upstash Redis REST client. No dependencies.
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

/*
redis executes a command against the Upstash Redis REST API.
overloads:
- ...cmd: array of Redis command arguments
*/
export async function redis(...cmd) {
  if (!URL_ || !TOKEN) {
    throw new Error('Redis is not configured. Add the Upstash Redis integration to this Vercel project.');
  }
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  const j = await r.json();
  if (j.error) throw new Error(`Redis: ${j.error}`);
  return j.result;
}
