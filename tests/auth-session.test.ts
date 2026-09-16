import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Session } from '@supabase/supabase-js';
import { observeSession } from '../src/lib/authSession.ts';

const tick = () => new Promise(resolve => setTimeout(resolve, 15));
test('auth work starts after the Supabase callback returns and cleanup cancels work', async () => {
  let emit!: (event: string, session: Session | null) => void;
  let insideCallback = false, calls = 0, unsubscribed = false;
  const stop = observeSession({
    onAuthStateChange(cb) { emit = cb; return {data:{subscription:{unsubscribe(){unsubscribed=true;}}}}; }
  }, async () => { assert.equal(insideCallback,false); calls++; }, () => {}, error => { throw error; });
  insideCallback = true;
  assert.equal(emit('INITIAL_SESSION',null), undefined);
  assert.equal(calls,0);
  insideCallback = false;
  await tick();
  assert.equal(calls,1);
  emit('SIGNED_IN',null);
  stop();
  await tick();
  assert.equal(calls,1);
  assert.equal(unsubscribed,true);
});
test('signout invalidates in-flight profile loads and stale errors', async () => {
  let emit!: (event: string, session: Session | null) => void;
  let release!: () => void;
  const gate = new Promise<void>(resolve => {release=resolve;});
  const rendered: string[] = [];
  const errors: unknown[] = [];
  const stop = observeSession({
    onAuthStateChange(cb) { emit=cb; return {data:{subscription:{unsubscribe(){}}}}; }
  }, async (session, isCurrent) => {
    if (session) { await gate; if (isCurrent()) rendered.push('signed-in'); throw new Error('stale'); }
    if (isCurrent()) rendered.push('signed-out');
  }, () => {}, error => errors.push(error));
  emit('SIGNED_IN', {user:{id:'test'}} as Session);
  await tick();
  emit('SIGNED_OUT',null);
  await tick();
  release();
  await tick();
  assert.deepEqual(rendered,['signed-out']);
  assert.deepEqual(errors,[]);
  stop();
});
