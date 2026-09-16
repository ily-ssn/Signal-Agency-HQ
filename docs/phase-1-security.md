# Phase 1 security repair

## Scope and status

This branch hardens authentication, database/API authorization, and invite registration in the existing React/Vite/Supabase/Express application. It preserves the existing design and business features. Migration 005 has been exercised against both tracked and legacy schemas in an isolated PostgreSQL test harness and applied to the hosted database. Migration 006 maps the legacy influencer role to creator without changing approval.

## Changes

- Signup always creates a pending creator. Editable signup metadata and browser email allowlists cannot grant staff roles.
- Profile writes use a column allowlist. Clients cannot write role, approval/reviewer fields, manager assignment, email, XP, health, or other protected fields. Approved owners/admins review creators through a narrow database function using the authenticated reviewer identity.
- The three database views use caller permissions and RLS. Pending/rejected sessions cannot read or write application domain tables. Existing per-user and staff policies continue to apply.
- Invite storage has RLS and no client grants. Registration validates a confirmed authenticated email, locks and consumes an invite, updates the profile, and saves the registration in one transaction. Retries by the same pending applicant are safe; reuse by another applicant is rejected. Predictable codes from the repository are retired.
- All API routes under /api require a verified Supabase session and an approved database profile, except GET /api/health and CORS preflight. Missing configuration returns an error. Research and service-role deal-tracker routes additionally require owner/admin/ops. Search clients attach bearer tokens.
- Auth subscriber work is deferred outside Supabase's auth lock. Later events invalidate stale profile loads and errors. Database failures cannot create fallback staff profiles.
- Removed the unused Vite server-key substitution.
- Vercel routes API requests to the existing Express entry point. The API compiles as native ES modules, matching the package configuration; a compiled-runtime smoke test catches module-loading failures that source-only tests miss.
- Corrected the eight original TypeScript diagnostics through React type declarations, the avatar field, a complete baseline data shape, and the notification enum. React declarations also required explicitly initializing the inactivity timer.

## Deployment sequence

1. Back up the database and verify migrations 001–004 are already present. Use PostgreSQL 15 or later.
2. Review every existing owner/admin/ops account through trusted administration. Earlier code allowed self-assigned roles, so existing privileged rows cannot be assumed legitimate. Verify the legitimate owner before removing unauthorized access. This patch does not guess which existing staff accounts are genuine.
3. Apply supabase/migrations/005_security_hardening.sql and 006_normalize_legacy_creator_role.sql using a trusted database migration connection. Do not rerun the historical migrations over an existing production database. Migration 005 supports legacy text roles, missing views, and older profile policies. It preserves records and retires the known unused sample invite codes. During this deployment all previously exposed unused invites were also retired, and the two owner-confirmed unauthorized staff accounts were returned to pending creator status.
4. Deploy the frontend and Express API together after the database migration. The old registration client intentionally loses its direct-write privileges; coordinate the rollout accordingly.
5. Configure server-only SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, plus the provider keys already used by the API. Keep service-role/provider credentials out of VITE_* variables and browser bundles. Set production ALLOWED_ORIGIN to the actual frontend origin. VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY remain browser configuration. VITE_API_URL is optional for the shared search client; the existing application otherwise expects /api on the frontend origin.
6. Issue fresh cryptographically random invite codes through trusted SQL/service-role administration. Do not reuse the old example codes or distribute codes publicly.
7. In a configured staging environment, verify Google login, invite registration, owner/admin approval and rejection, signout, token refresh, creator isolation, and API access for creator/staff/pending accounts. Verify Express is actually served at /api; the audit's live deployment returned 404 for that path.

## Validation

Run:
- npm run test:security
- npm run lint
- npx tsc --noEmit -p api/tsconfig.json
- npm run build

The regression suite uses Node's test runner, the real Express middleware/routes, and in-memory PostgreSQL via PGlite. It applies the actual migration SQL, with only extension installation and hosted Realtime publication statements excluded. It exercises hostile role updates, caller-scoped views, pending staff, private invites, retry/reuse, transactional rollback, review permissions, API denial cases, deferred callbacks and stale-session invalidation.

The harness does not prove hosted OAuth redirects, PostgREST deployment configuration, Realtime delivery, or multi-connection concurrency. SQL row locks protect invite redemption, but real concurrent-client verification remains a staging check. Live credentials and production data are not used.

## Intentional limits

- Role assignment remains trusted administration; there is no new role-management UI.
- Anonymous access to internal views is denied. This does not introduce a public creator-directory or public media-kit data policy.
- The existing deal-tracker query references active_campaigns, which is not defined in the tracked schema. It is now staff-only and returns an explicit error if unavailable; business functionality is outside Phase 1.
- The existing bundle-size warning and later audit phases are outside this repair.
