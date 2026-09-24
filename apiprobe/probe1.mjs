// Probe 1 — reproduce the CRM 502 locally with a stubbed Airtable.
process.env.AIRTABLE_TOKEN = 'patFAKEfakefakefake';
process.env.ALLOW_DEMO_AUTH = 'true';
process.env.NODE_ENV = 'development';
process.env.PORT = '3999';
delete process.env.VERCEL;

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('api.airtable.com')) {
    console.log('[stub] airtable <-', u.slice(0, 120));
    return new Response(JSON.stringify({ records: [{ id: 'recAAAAAAAAAAAAAA', fields: { x: 1 } }] }), {
      status: 200, headers: { 'content-type': 'application/json' },
    });
  }
  console.log('[stub] passthrough', u.slice(0, 80));
  return realFetch(url, init);
};

process.on('unhandledRejection', r => console.log('### PROBE saw unhandledRejection:', r));
process.on('uncaughtException', e => console.log('### PROBE saw uncaughtException:', e));

await import('./server.js');

await new Promise(r => setTimeout(r, 600));

const routes = [
  '/api/health',
  '/api/crm/creators/all',
  '/api/crm/brands/all',
  '/api/crm/candidates?pageSize=50',
  '/api/crm-search?q=abc',
];

for (const route of routes) {
  const started = Date.now();
  try {
    const res = await realFetch(`http://127.0.0.1:3999${route}`, {
      headers: {
        // Exactly what Vercel puts on the request.
        'x-forwarded-for': '203.0.113.77',
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'signal.example.com',
        'x-real-ip': '203.0.113.77',
      },
      signal: AbortSignal.timeout(15000),
    });
    const body = await res.text();
    console.log(`\n>>> ${route}\n    ${res.status} in ${Date.now() - started}ms\n    ${body.slice(0, 220)}`);
  } catch (e) {
    console.log(`\n>>> ${route}\n    THREW after ${Date.now() - started}ms: ${e.name}: ${e.message}`);
  }
}

console.log('\n--- alive check ---');
try {
  const r = await realFetch('http://127.0.0.1:3999/api/health');
  console.log('health after CRM:', r.status);
} catch (e) { console.log('health after CRM THREW:', e.message); }

process.exit(0);
