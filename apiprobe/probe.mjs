// Import the compiled server exactly as the platform would, then drive the
// CRM route with a stubbed Airtable so the failure is ours, not the network.
process.env.SUPABASE_URL = 'https://placeholder.supabase.co';
process.env.SUPABASE_ANON_KEY = 'x';
process.env.AIRTABLE_TOKEN = 'patTEST';
process.env.AIRTABLE_BASE_ID = 'appTuHGZ1IVuAOZy6';

const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('api.airtable.com')) {
    console.log('  -> airtable call:', u.replace(/^https:\/\/api\.airtable\.com/, ''));
    return new Response(JSON.stringify({ records: [{ id: 'rec1', fields: { fldX: 'hi' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return realFetch(url, init);
};

try {
  const mod = await import('./server.js');
  console.log('IMPORT OK. default export:', typeof mod.default);
} catch (e) {
  console.log('IMPORT FAILED:', e.message);
  console.log(e.stack?.split('\n').slice(0, 4).join('\n'));
}
