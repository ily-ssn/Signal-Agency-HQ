/**
 * The API must compile to the module format the runtime expects.
 *
 * WHAT THIS CAUGHT. package.json says `"type": "module"`, which applies to
 * every .js file under it — including the API's compiled output. api/
 * tsconfig.json said `"module": "commonjs"`, so it emitted `exports` and
 * `require` into .js files, and Node refused them at import:
 *
 *   ReferenceError: exports is not defined in ES module scope
 *   ... at /var/task/api/server.js:5:23
 *
 * The function died before serving anything, so EVERY /api route answered
 * FUNCTION_INVOCATION_FAILED — including /api/health. Not one broken
 * endpoint: no API at all, for as long as this was true.
 *
 * It hid well. `tsx` runs the TypeScript directly and never emits, so local
 * development was fine. Node 22 also retries an ambiguous .js file as
 * CommonJS when ESM parsing fails, which is why importing the compiled
 * output by hand appeared to work here and did not work on the deployment.
 * Neither path exercises what the host actually does.
 *
 * A unit test can, because the mismatch is visible in the two config files.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const ROOT = join(__dirname, '..');

/** tsconfig files allow comments, which JSON.parse does not. */
function readJsonc(path: string): Record<string, never> {
  const text = readFileSync(path, 'utf8')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  return JSON.parse(text);
}

describe('the API compiles to the format its runtime expects', () => {
  const pkg = readJsonc(join(ROOT, 'package.json')) as { type?: string };
  const api = readJsonc(join(ROOT, 'api', 'tsconfig.json')) as {
    compilerOptions?: { module?: string; moduleResolution?: string };
  };
  const mod = (api.compilerOptions?.module ?? '').toLowerCase();
  const res = (api.compilerOptions?.moduleResolution ?? '').toLowerCase();

  it('knows which format the package declares', () => {
    expect(pkg.type).toBe('module');
  });

  it('does not emit CommonJS into a package that declares ESM', () => {
    // The exact mismatch that took the API off the air.
    expect(mod).not.toBe('commonjs');
  });

  it('emits ESM', () => {
    expect(['nodenext', 'node16', 'esnext', 'es2020', 'es2022']).toContain(mod);
  });

  it('resolves the .js specifiers the source actually uses', () => {
    // api/server.ts imports './services.js'. Under "node" resolution with an
    // ESM target that does not resolve to services.ts, so the build breaks in
    // a different way instead.
    const server = readFileSync(join(ROOT, 'api', 'server.ts'), 'utf8');
    if (/from '\.\/[a-z-]+\.js'/.test(server)) {
      expect(['nodenext', 'node16', 'bundler']).toContain(res);
    }
  });
});
