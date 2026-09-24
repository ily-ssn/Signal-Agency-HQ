// Probe 2: production-shaped. Real middleware chain (verifyAuth + staffOnly),
// stubbed Supabase + Airtable over global fetch. Vercel-like: VERCEL=1, XFF header.
import http from 'node:http';

process.env.NODE_ENV = 'production';
process.env.VERCEL = '1';
delete process.env.ALLOW_DEMO_AUTH;
process.env.AIRTABLE_TOKEN = 'patTESTTESTTESTTEST';
process.env.SUPABASE_URL = 'https://fake.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-fake';
process.env.ALLOWED_ORIGIN = 'https://withsignal.agency';

const MODE = process.env.PROBE_MODE || 'ok';
let airtableCalls = 0;

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url;

  if (url.includes('fake.supabase.co/auth/v1/user')) {
    return new Response(JSON.stringify({ id: 'user-1', email: 'shayne@withsignal.agency', aud: 'authenticated' }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url.includes('fake.supabase.co/rest/v1/profiles')) {
    return new Response(JSON.stringify({ role: 'owner' }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }
  if (url.includes('api.airtable.com')) {
    airtableCalls++;
    if (MODE === 'blocked') return realFetch(input, init);            // real, egress-denied
    if (MODE === 'hang') { await new Promise(r => setTimeout(r, 60000)); }
    if (MODE === 'throw') throw new TypeError('fetch failed');
    // default: a page of records
    const recs = Array.from({ length: 100 }, (_, i) => ({
      id: 'rec' + String(i).padStart(14, 'A'), createdTime: new Date().toISOString(),
      fields: { fldoZmtG6dSMRS7F4: 'Creator ' + i },
    }));
    const body = MODE === 'paged' && airtableCalls < 30
      ? { records: recs, offset: 'off' + airtableCalls }
      : { records: recs };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return realFetch(input, init);
};

console.log('### MODE =', MODE);
const app = (await import('./server.js')).default;
console.log('### import ok');

const server = http.createServer(app);
await new Promise(r => server.listen(4312, r));

async function hit(path) {
  const s = Date.now();
  try {
    const res = await realFetch('http://127.0.0.1:4312' + path, {
      headers: {
        Authorization: 'Bearer realish.jwt.token',
        Origin: 'https://withsignal.agency',
        'X-Forwarded-For': '203.0.113.9',
        'X-Forwarded-Proto': 'https',
      },
    });
    const text = await res.text();
    console.log(`### ${path} -> ${res.status} in ${Date.now() - s}ms ct=${res.headers.get('content-type')} len=${text.length}`);
    console.log('###   rl-headers:', JSON.stringify(Object.fromEntries([...res.headers].filter(([k]) => k.toLowerCase().startsWith('ratelimit')))));
    console.log('###   body:', text.slice(0, 220));
  } catch (e) {
    console.log(`### ${path} -> THREW after ${Date.now() - s}ms:`, e.name, e.message, e.cause?.message);
  }
}

await hit('/api/health');
await hit('/api/crm/candidates?pageSize=50');
await hit('/api/crm/creators/all');
await hit('/api/crm-diagnose');
console.log('### airtableCalls =', airtableCalls);
console.log('### alive at end');
process.exit(0);
