import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, dirname, resolve } from 'node:path';

test('compiled API starts as ESM and rejects unauthenticated requests', () => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const output = mkdtempSync(join(root, '.api-runtime-test-'));
  try {
    execFileSync(process.execPath, [join(root, 'node_modules/typescript/bin/tsc'),
      '-p', 'api/tsconfig.json', '--outDir', output], { cwd: root, timeout: 60000 });
    const entry = pathToFileURL(join(output, 'server.js')).href;
    execFileSync(process.execPath, ['--input-type=module', '-e', `
      import assert from 'node:assert/strict';
      const { default: app } = await import(${JSON.stringify(entry)});
      const server = app.listen(0, '127.0.0.1');
      await new Promise(resolve => server.once('listening', resolve));
      try {
        const url = 'http://127.0.0.1:' + server.address().port;
        const health = await fetch(url + '/api/health');
        assert.equal(health.status, 200);
        assert.equal((await health.json()).status, 'ok');
        assert.equal((await fetch(url + '/api/deal-tracker')).status, 401);
        for (let i = 0; i < 120; i++) {
          assert.equal((await fetch(url + '/api/health', { headers: {
            'X-Forwarded-For': '192.0.2.10', 'Forwarded': 'for=198.51.100.' + (i + 1)
          } })).status, 200);
        }
        assert.equal((await fetch(url + '/api/health', { headers: {
          'X-Forwarded-For': '192.0.2.10', 'Forwarded': 'for=203.0.113.5'
        } })).status, 429);
        assert.equal((await fetch(url + '/api/health', { headers: {
          'X-Forwarded-For': '192.0.2.11'
        } })).status, 200);
      } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    `], { cwd: root, timeout: 30000, env: { ...process.env, NODE_ENV: 'test', VERCEL: '1',
      ANTHROPIC_API_KEY: 'test-placeholder', SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' } });
  } finally {
    if (dirname(resolve(output)) !== resolve(root)) throw new Error('Unsafe test cleanup path');
    rmSync(output, { recursive: true, force: true });
  }
});
