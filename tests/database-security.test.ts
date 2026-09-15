import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

for (const legacy of [false, true]) test('database authorization and atomic registration: ' + (legacy ? 'legacy live schema' : 'tracked schema'), async t => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users (
        id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz,
        raw_user_meta_data jsonb DEFAULT '{}', raw_app_meta_data jsonb DEFAULT '{}'
      );
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
    `);
    const dir = new URL('../supabase/migrations/', import.meta.url);
    for (const name of (await readdir(dir)).filter(n => n.endsWith('.sql')).sort()) {
      // Extensions and hosted Realtime publication are outside this in-memory harness.
      let sql = (await readFile(new URL(name, dir), 'utf8'))
        .replace(/^CREATE EXTENSION[^;]+;/gm, '')
        .replace(/^ALTER PUBLICATION[^;]+;/gm, '');
      if (legacy && name === '001_initial_schema.sql') {
        sql = sql.replace(/role(\s+)user_role/g, 'role$1text').replace(/RETURNS user_role/g,'RETURNS text');
      }
      if (legacy && name === '005_security_hardening.sql') {
        await db.exec(`
          DROP VIEW creator_roster,pipeline_summary,unread_notification_counts;
          CREATE POLICY legacy_open_read ON profiles FOR SELECT TO authenticated USING (true);
          CREATE POLICY legacy_recursive_staff ON profiles FOR SELECT TO authenticated
            USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id=auth.uid() AND p.role='admin'));
          CREATE POLICY legacy_open_registration ON pending_registrations FOR INSERT WITH CHECK (true);
          CREATE TABLE tasks(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
          ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
          CREATE POLICY legacy_tasks ON tasks FOR SELECT TO authenticated USING (true);
        `);
      }
      await db.exec(sql);
    }
    // Migration must tolerate being applied again.
    await db.exec(await readFile(new URL('005_security_hardening.sql', dir), 'utf8'));
    const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
    for (let n = 1; n <= 9; n++) {
      await db.query(`INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data)
        VALUES ($1,$2,$3,'{"role":"owner","approval_status":"approved"}')`,
        [id(n), `user${n}@example.test`, n === 9 ? null : new Date()]);
    }
    await db.query("UPDATE profiles SET role='owner',approval_status='approved' WHERE id=$1", [id(1)]);
    await db.query("UPDATE profiles SET approval_status='approved' WHERE id IN ($1,$2)", [id(2),id(3)]);
    await db.query("UPDATE profiles SET role='admin' WHERE id=$1", [id(8)]);
    const asUser = (n: number, sql: string, params: any[] = [], role = 'authenticated') =>
      db.transaction(async tx => {
        assert.ok(['authenticated','anon'].includes(role));
        await tx.exec(`SET LOCAL ROLE ${role}`);
        await tx.query("SELECT set_config('request.jwt.claim.sub',$1,true)", [n ? id(n) : '']);
        return tx.query(sql, params);
      });
    const register = (n: number, code: string) => asUser(n,
      "SELECT (public.complete_registration($1,'Test Creator','Instagram','@creator','Lifestyle')).*",
      [code]);
    await t.test('signup ignores forged role and approval metadata', async () => {
      const result = await db.query("SELECT role,approval_status FROM profiles WHERE id=$1", [id(4)]);
      assert.deepEqual(result.rows, [{role:'creator',approval_status:'pending'}]);
    });
    await t.test('privileged profile fields and direct inserts cannot be written', async () => {
      for (const field of ["role='owner'", "approval_status='approved'", "approved_by=null",
        "approved_at=now()", "email='forged@example.test'", "manager_id=null", "xp=9999"]) {
        await assert.rejects(asUser(2, `UPDATE profiles SET ${field} WHERE id=$1`, [id(2)]), /permission denied/);
      }
      await assert.rejects(asUser(1, "UPDATE profiles SET role='admin' WHERE id=$1", [id(2)]), /permission denied/);
      await assert.rejects(asUser(4, "INSERT INTO profiles(id,username,full_name) VALUES ($1,'forged','Forged')", [id(4)]), /permission denied/);
      await asUser(2, "UPDATE profiles SET full_name='Allowed' WHERE id=$1", [id(2)]);
      const other = await asUser(2, "UPDATE profiles SET full_name='Forbidden' WHERE id=$1 RETURNING id", [id(3)]);
      assert.equal(other.rows.length, 0);
    });
    await t.test('all views respect caller row policies', async () => {
      await db.query("INSERT INTO deals(id,title,brand_name) VALUES ($1,'A','Brand A'),($2,'B','Brand B')", [id(20),id(21)]);
      await db.query("INSERT INTO deal_creators(deal_id,creator_id) VALUES ($1,$2),($3,$4)", [id(20),id(2),id(21),id(3)]);
      const roster = await asUser(2, "SELECT id FROM creator_roster");
      assert.deepEqual(roster.rows, [{id:id(2)}]);
      const pipeline = await asUser(2, "SELECT id FROM pipeline_summary");
      assert.deepEqual(pipeline.rows, [{id:id(20)}]);
      const counts = await asUser(2, "SELECT user_id FROM unread_notification_counts");
      assert.ok(counts.rows.every((r: any) => r.user_id === id(2)));
      assert.equal((await asUser(1, "SELECT id FROM pipeline_summary")).rows.length, 2);
      for (const view of ['creator_roster','pipeline_summary','unread_notification_counts']) {
        await assert.rejects(asUser(0, `SELECT * FROM ${view}`, [], 'anon'), /permission denied/);
      }
      assert.equal((await asUser(4, "SELECT * FROM pipeline_summary")).rows.length, 0);
    });
    await t.test('pending staff cannot inherit staff access', async () => {
      assert.deepEqual((await asUser(8, "SELECT is_agency_staff() AS staff,current_user_role() AS role")).rows,
        [{staff:false,role:null}]);
      assert.equal((await asUser(8, "SELECT * FROM pending_registrations")).rows.length, 0);
      await db.exec("INSERT INTO resources(title,category,file_url,file_type) VALUES ('Private resource','guides','https://example.test/guide.pdf','pdf')");
      assert.equal((await asUser(4, "SELECT * FROM resources")).rows.length, 0);
      assert.equal((await asUser(2, "SELECT * FROM resources")).rows.length, 1);
    });
    await db.exec("INSERT INTO invite_codes(code) VALUES ('TEST-SECRET-A'),('TEST-SECRET-B'),('TEST-ROLLBACK'),('SIGNAL-2026-ALPHA')");
    await db.exec(await readFile(new URL('005_security_hardening.sql', dir), 'utf8'));
    await t.test('invites are private and known seed codes are retired', async () => {
      for (const statement of ["SELECT * FROM invite_codes", "UPDATE invite_codes SET is_used=false",
        "DELETE FROM invite_codes", "INSERT INTO invite_codes(code) VALUES ('FORGED')"]) {
        await assert.rejects(asUser(4, statement), /permission denied/);
      }
      await assert.rejects(register(4, 'SIGNAL-2026-ALPHA'), /Invalid or already used/);
      await assert.rejects(asUser(0, "SELECT complete_registration('TEST-SECRET-A','Name','Instagram','name',null)", [], 'anon'), /permission denied/);
      await assert.rejects(asUser(4, "INSERT INTO pending_registrations(user_id,email,full_name) VALUES ($1,'fake','Name')", [id(4)]), /permission denied/);
    });
    await t.test('registration consumes once, supports retry, and uses authenticated identity', async () => {
      await register(4, 'test-secret-a');
      await register(4, 'TEST-SECRET-A');
      const invite = await db.query("SELECT used_by,used_by_email,is_used FROM invite_codes WHERE code='TEST-SECRET-A'");
      assert.deepEqual(invite.rows, [{used_by:id(4),used_by_email:'user4@example.test',is_used:true}]);
      assert.equal((await db.query("SELECT * FROM pending_registrations WHERE user_id=$1", [id(4)])).rows.length, 1);
      await assert.rejects(register(5, 'TEST-SECRET-A'), /Invalid or already used/);
      await assert.rejects(register(4, 'TEST-SECRET-B'), /already redeemed/);
      await assert.rejects(register(9, 'TEST-SECRET-B'), /Confirmed email/);
      await assert.rejects(register(2, 'TEST-SECRET-B'), /not available/);
      await assert.rejects(asUser(5, "SELECT complete_registration('TEST-SECRET-B','','Other','',null)"), /Invalid registration details/);
    });
    await t.test('failed registration rolls back profile and invite writes', async () => {
      await db.query("INSERT INTO pending_registrations(user_id,email,full_name) VALUES ($1,'user6@example.test','Collision')", [id(7)]);
      const before = (await db.query("SELECT full_name FROM profiles WHERE id=$1", [id(6)])).rows;
      await assert.rejects(register(6, 'TEST-ROLLBACK'), /unique_email_registration/);
      assert.deepEqual((await db.query("SELECT full_name FROM profiles WHERE id=$1", [id(6)])).rows, before);
      assert.deepEqual((await db.query("SELECT is_used,used_by FROM invite_codes WHERE code='TEST-ROLLBACK'")).rows,
        [{is_used:false,used_by:null}]);
    });
    await t.test('only approved administrators can review; reviewer comes from session', async () => {
      for (const n of [2,4,8]) {
        await assert.rejects(asUser(n, "SELECT review_registration($1,'approved',null)", [id(5)]), /Approved owner\/admin/);
      }
      await assert.rejects(asUser(1, "SELECT review_registration($1,'approved',null)", [id(1)]), /Approved owner\/admin/);
      await asUser(1, "SELECT review_registration($1,'approved','Reviewed')", [id(4)]);
      assert.deepEqual((await db.query("SELECT approval_status,approved_by FROM profiles WHERE id=$1", [id(4)])).rows,
        [{approval_status:'approved',approved_by:id(1)}]);
      assert.deepEqual((await db.query("SELECT status,reviewed_by FROM pending_registrations WHERE user_id=$1", [id(4)])).rows,
        [{status:'approved',reviewed_by:id(1)}]);
      await asUser(1, "SELECT review_registration($1,'rejected',null)", [id(4)]);
      assert.equal((await asUser(4, "SELECT * FROM resources")).rows.length, 0);
    });
  } finally {
    await db.close();
  }
});
