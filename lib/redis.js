// Storage on Vercel Blob (private store), behind the same tiny redis() interface the app already uses.
// Supports only what the app calls: GET key, SET key value [NX] [EX seconds], DEL key.
import { get, put, del } from '@vercel/blob';

const ACCESS = 'private';

function ensureConfigured() {
  // New Blob connections use OIDC (BLOB_STORE_ID); older ones use a token.
  if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('Storage is not configured. Create a private Vercel Blob store and connect it to this project.');
  }
}

const path = (key) => `kv/${encodeURIComponent(key)}.json`;

async function read(key) {
  const r = await get(path(key), { access: ACCESS, useCache: false });
  if (!r || !r.stream) return null;
  const rec = JSON.parse(await new Response(r.stream).text());
  if (rec.exp && Date.now() > rec.exp) return null;
  return rec.v;
}

async function write(key, value, exSeconds) {
  const rec = { v: value, exp: exSeconds ? Date.now() + exSeconds * 1000 : null };
  await put(path(key), JSON.stringify(rec), {
    access: ACCESS, addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json',
  });
}

export async function redis(cmd, key, value, ...opts) {
  ensureConfigured();
  const op = String(cmd).toUpperCase();
  if (op === 'GET') return read(key);
  if (op === 'SET') {
    const flags = opts.map((x) => String(x).toUpperCase());
    const ex = flags.includes('EX') ? Number(opts[flags.indexOf('EX') + 1]) : null;
    if (flags.includes('NX') && (await read(key)) != null) return null;
    await write(key, value, ex);
    return 'OK';
  }
  if (op === 'DEL') { await del(path(key)); return 1; }
  throw new Error(`Unsupported storage command: ${op}`);
}
