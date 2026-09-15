import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createAuthMiddleware, requireStaff, type AuthDependencies, type AuthRequest } from '../api/auth.ts';

async function serve(app: express.Express, run: (url: string) => Promise<void>) {
  const server = app.listen(0,'127.0.0.1');
  await new Promise<void>(resolve => server.once('listening',resolve));
  try { await run('http://127.0.0.1:' + (server.address() as AddressInfo).port); }
  finally { server.closeAllConnections(); await new Promise<void>((resolve,reject) => server.close(e => e ? reject(e) : resolve())); }
}
test('verified identity and approved database role are required', async t => {
  let role='creator', approval='approved', profileError=false, valid=true;
  const lookedUp: string[] = [];
  const deps: AuthDependencies = {
    configured:true,
    getUser: async () => ({data:{user:valid ? {id:'verified-id',email:'real@example.test',user_metadata:{role:'owner'}} : null},error:null}),
    getProfile: async id => { lookedUp.push(id); return {data:{role,approval_status:approval},error:profileError ? new Error('offline') : null}; }
  };
  const app=express();
  app.use(express.json(), createAuthMiddleware(deps));
  app.post('/protected',(req: AuthRequest,res) => res.json(req.verifiedUser));
  app.get('/staff',requireStaff,(_req,res) => res.json({ok:true}));
  await serve(app, async url => {
    const request = (token?: string) => fetch(url+'/protected',{
      method:'POST',headers:{'Content-Type':'application/json',...(token ? {Authorization:token} : {})},
      body:JSON.stringify({userId:'owner-id',role:'owner'})});
    await t.test('missing, malformed, placeholder and invalid tokens denied', async () => {
      for (const token of [undefined,'Basic abc','Bearer demo-token','Bearer placeholder','Bearer a b']) {
        assert.equal((await request(token)).status,401);
      }
      valid=false;
      assert.equal((await request('Bearer forged')).status,401);
      valid=true;
    });
    await t.test('unconfigured authentication fails closed', async () => {
      deps.configured=false;
      assert.equal((await request('Bearer token')).status,503);
      deps.configured=true;
    });
    await t.test('pending, rejected and unknown roles denied; database failure denied', async () => {
      for (const status of ['pending','rejected']) {
        approval=status; assert.equal((await request('Bearer token')).status,403);
      }
      approval='approved'; role='superuser';
      assert.equal((await request('Bearer token')).status,403);
      role='creator'; profileError=true;
      assert.equal((await request('Bearer token')).status,503);
      profileError=false;
    });
    await t.test('request identity and signup metadata cannot grant staff access', async () => {
      const response=await request('Bearer token');
      assert.equal(response.status,200);
      assert.deepEqual(await response.json(),{id:'verified-id',email:'real@example.test',role:'creator'});
      assert.ok(lookedUp.every(id => id === 'verified-id'));
      assert.equal((await fetch(url+'/staff',{headers:{Authorization:'Bearer token'}})).status,403);
      for (const staff of ['owner','admin','ops']) {
        role=staff;
        assert.equal((await fetch(url+'/staff',{headers:{Authorization:'Bearer token'}})).status,200);
      }
    });
  });
});
test('real API protects every provider/service-role route while health remains public', async () => {
  process.env.NODE_ENV='test';
  const {default: app}=await import('../api/server.ts');
  await serve(app, async url => {
    for (const [method,path] of [['POST','/api/ai'],['POST','/api/ai/stream'],['POST','/api/tavily/search'],
      ['POST','/api/youtube/search'],['GET','/api/research'],['GET','/api/deal-tracker']]) {
      assert.equal((await fetch(url+path,{method})).status,401, path);
    }
    assert.equal((await fetch(url+'/api/health')).status,200);
  });
});
