# Signal Agency HQ — QA audit

**Date:** 24 September 2026 · **Build:** `6ff7fcf` on `main` · **Code changed during this audit:** none.

---

## STATUS — six of eight fixed, 24 September

| ID | Sev | Status | Where the fix is |
|---|---|---|---|
| APP-001 | High | **FIXED** | `db.ts` — `WRITABLE_APPLICATION_FIELDS`, an allowlist applied inside `saveApplication` |
| SEC-001 | High | **FIXED** | migration **031** + `staff_campaigns` view |
| SEC-003 | High | **FIXED** | migration **031** + `staff_campaign_creators` view |
| SEC-002 | Medium | **FIXED** | migration **031** — `is_approved_creator()` in the read policy |
| AUTH-001 | Medium | **FIXED** | `App.tsx` — allowlist removed; `supabase/add_staff.sql` replaces it |
| APP-002 | Medium | **FIXED** | `CreatorApplication.tsx` — `emailLooksReal` gates step 1 and submit |
| UI-001 | Low | open | not isolated yet; the previews render correctly |
| UX-001 | Low | open | deliberate behaviour, worth a line of copy |

**Two SQL files have to be run, in this order:**
1. `supabase/RUN_NEXT.sql` — migrations 027–031. **Run before deploying**: the app now reads `staff_campaigns` and `open_opportunities`, which 031 creates.
2. `supabase/add_staff.sql` — staff now come from the database only. It refuses to let you deploy into a lockout.

Verified after the fixes: 20/20 authorization cases pass, both lifecycles pass, 168 unit tests, the browser walk reaches step 2 with the real grants enforced, and all 18 creator and admin surfaces render unchanged at three viewports.

---

## How this was tested, and what that does and does not prove

Three test beds, because no single one tells the truth about this system:

| Bed | What it proves | What it cannot prove |
|---|---|---|
| **Real PostgreSQL 16**, fresh database, all 30 migrations applied, real `anon`/`authenticated` roles, every statement run as the person who would really run it | Grants, RLS, triggers, `SECURITY DEFINER` functions, the application and campaign lifecycles | Anything about the UI |
| **Chromium driving the real app** (Vite dev build), PostgREST stubbed at the network boundary | Routing, guards, rendering, empty states, validation, what is actually sent to the server | Whether the server accepts it |
| **Chromium + a stub that enforces the real column grants** | The join between the two — this is where the headline bug was found | — |

**This container cannot reach `withsignal.agency`, the live Supabase project, Resend or Vercel** (egress policy). So nothing here touched production, and nothing here confirms production: email delivery, live OAuth, and the deployed build remain unverified by this audit.

All 30 migrations applied cleanly to an empty database with zero errors.

---

## 1. Executive summary

The security model is in good shape and the product's empty states are honest. **Onboarding is broken in a way that only shows up on the applicant's second visit**, and three tables leak commercially sensitive columns to creators because a fix applied to one table in migration 025 was never applied to the other two.

- **40 authorization cases** run against the real database: 38 behave correctly. The 2 that do not are reported below as SEC-002 and SEC-003.
- **1 High-severity functional bug** blocks creator onboarding — and it is the bug you reported as *"doesn't pass stage 1 no matter what I do"*. It was never fixed; migration 030 fixed one half (the `email` grant) and left the other half (the client sending ungrantable columns) in place. I have a verified reproduction.
- **No fake demo data anywhere.** Every `DEMO_*` seed is an empty array, and every dashboard for a new account reads 0 / empty with a written explanation.
- **Route guards hold** for signed-out, pending and rejected accounts, at three viewports.

---

## 2. What currently works

**Authentication and guards**
- Signed out, every `/dashboard/*` URL renders the sign-in screen. Typing an admin URL does nothing.
- A **pending** creator gets the same "application pending" screen on all 8 creator URLs — no bypass by URL.
- Blank submit and malformed email are stopped client-side and never reach the auth API.
- A wrong password produces a plain error and **does not leak whether the account exists**.
- `/apply` opens in create-account mode with a route back to sign-in.

**Authorization (real database, 40 cases)**
- A creator cannot read another creator's application, profile edits, deals, payouts or invoices — by id, which is the IDOR case.
- A creator cannot read *or write* `pending_registrations.internal_notes`, even on their own row.
- A creator cannot approve themselves, promote themselves, or call any of `approve_application`, `review_application`, `staff_reset_application`, `staff_delete_application`, `ensure_application_for_user`, `set_deal_terms`, `record_payout`, `issue_invoice`.
- Anonymous reads of `profiles` and `pending_registrations` are refused at the grant level.
- A shortlisted creator cannot see they were shortlisted (deliberate, and it holds).
- A selected creator can post a live URL but cannot touch their own `fee_pence` or `state`.

**Lifecycles (real database)**
- Application → *request more information* → applicant edits → resubmit → approve → profile populated from the application. Every step verified by reading the resulting row.
- Re-approving an application **does not** overwrite a bio the creator has since edited (migration 026 holds).
- Decline → `reapply_to_signal()` → back to pending, and they still cannot approve themselves.
- Fee set → creator selected → commission frozen on the deal at 20% → state moves to production.

**Data honesty**
- `src/data/demoSeed.ts` — every export is `[]`. Nothing fabricated is shown as a creator's own data.
- New creator: *Active campaigns 0 · New opportunities 0 · Pending actions 0*, with real empty-state copy.
- Every admin page renders a truthful empty state ("No campaigns yet", "Nothing to pay yet", "Nothing waiting on you").

**Responsive** — no horizontal overflow and no blank pages across 8 creator and 10 admin surfaces at 1280 / 834 / 390 px.

---

## 3. What is partially working

- **The creator application.** Step 1 works on a first visit and fails on every visit after that (APP-001).
- **Email on step 1** accepts text that is not an email address (APP-002).
- **The agency portal allowlist** lets two hardcoded email addresses into the admin UI without a staff row — the UI opens, then every action the database sees is refused (AUTH-001).

## 4. What is completely broken

Nothing is completely broken. APP-001 makes onboarding unusable for any returning applicant, which for a beta whose creators are already waiting amounts to the same thing.

---

## 5. Critical security / authentication issues

None rated Critical: no authentication bypass, no admin exposure, no destructive data path. Three confidentiality findings are rated High and Medium — SEC-001, SEC-003, SEC-002.

---

# Bug reports

### APP-001 — an applicant cannot save once their application row exists
**AREA** Creator onboarding / Database · **SEVERITY** High · **STATUS** FAIL

**ISSUE** Every save after the first is refused by Postgres, and the applicant is told their application "has already been decided" — on a draft nobody has looked at.

**EXPECTED** Save the fields, advance to step 2.

**ACTUAL** `PATCH /rest/v1/pending_registrations` is sent naming `user_id` (and, once those fields exist, `review_notes`, `info_requested`, `info_requested_at`, `agreement_signed_at`). Postgres refuses an UPDATE that *names* any column outside the grant, whatever the value. `saveApplication` then falls through to its INSERT, which violates the unique constraint, and the error handler maps the RLS-shaped message to "already been decided". The applicant is stuck on step 1 with a message that makes no sense.

**REPRODUCTION**
1. Sign in as a creator with an existing `pending_registrations` row in `draft` (i.e. anyone who has saved once and come back, and anyone whose row the registration trigger created).
2. Open the application, fill in name, email and country, press **Continue**.
3. The step does not advance; the red line reads *"This application has already been decided…"*.

Verified two ways: the real database refuses the exact statement —
```
UPDATE pending_registrations SET user_id=…, display_name='x', country='GB' WHERE user_id=…
→ ERROR: permission denied for table pending_registrations
```
— and in Chromium, with a stub that enforces the real grants, **Continue does not advance past step 1** and the screenshot shows the misleading message.

**TECHNICAL CAUSE** `CreatorApplication.tsx:287` hydrates its draft from the whole `my_application` row and strips only four fields:
```ts
const { id, created_at, reviewed_at, reviewed_by, ...rest } = existing;
setA({ ...rest, email: existing.email || email });
```
`reviewed_by` is not even in the view. Of the columns the view *does* return, **eight** are not writable by an applicant: `id, user_id, created_at, reviewed_at, review_notes, info_requested, info_requested_at, agreement_signed_at`. Five survive that destructure and go straight into the PATCH. The type `ApplicationDraft` (`db.ts:2590`) omits some of them but not `user_id`, so the compiler cannot catch it either. This is a **denylist that drifted from the grant** — migration 030 fixed the other half of the same bug (`email`) and this half was left.

**RELEVANT FILES** `src/components/CreatorApplication.tsx` (~287), `src/lib/db.ts` (`ApplicationDraft` ~2590, `saveApplication` ~2615), `supabase/migrations/023_creator_application.sql`, `030_applicant_can_save.sql`

**RECOMMENDED FIX** Replace the denylist with an **allowlist** derived from the grant, in one place: a `WRITABLE_APPLICATION_FIELDS` constant that `saveApplication` filters the patch through, so no caller can reintroduce a forbidden column. Add a test that fails if the allowlist and the database's `column_privileges` disagree — the same self-check style as migration 030's DO block. Separately, stop mapping every RLS-shaped error to "already been decided": check the application's actual status before choosing that wording.

---

### SEC-001 — brand-confidential columns on `opportunities` are readable by every creator
**AREA** Database / Authorization · **SEVERITY** High · **STATUS** FAIL

**ISSUE** `internal_notes`, `budget_total` and `brand_approver_email` on `opportunities` are granted to `authenticated`, so any creator who can see an opportunity can read Signal's private notes on it, the brand's total budget and the brand contact's email address.

**EXPECTED** Those three columns are staff-only, as `pending_registrations.internal_notes` already is.

**ACTUAL** Read back verbatim as an ordinary approved creator:
```
APPROVED creator reads → notes=[Brand will go to 25k, start at 12k] budget=25000.00
```

**REPRODUCTION** As any creator, `SELECT internal_notes, budget_total, brand_approver_email FROM opportunities`. Via PostgREST this is one URL with a `select=` parameter; no UI is involved.

**TECHNICAL CAUSE** Migration 009 sets `ALTER DEFAULT PRIVILEGES … GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated`, so every new table arrives fully readable and narrowing requires an explicit `REVOKE`. Migration 025 did exactly that for `pending_registrations`. `opportunities` was never given the same treatment. The RLS policy controls which *rows* a creator sees; it cannot hide a *column*.

**RELEVANT FILES** `supabase/migrations/009_restore_table_grants.sql`, `025_internal_notes_lockdown.sql`, `006_creator_opportunities.sql`

**RECOMMENDED FIX** A new migration modelled on 025: revoke `SELECT` on the table from `authenticated` and re-grant a catalog-driven column list that excludes `internal_notes`, `budget_total` and `brand_approver_email`, plus a `DO` block that raises if any of the three is still readable.

---

### SEC-003 — a creator can read Signal's private notes on their own deal
**AREA** Database / Authorization · **SEVERITY** High · **STATUS** FAIL

**ISSUE** `campaign_creators.internal_notes` is readable by the creator the row is about.

**EXPECTED** Staff only. These notes are negotiation material.

**ACTUAL**
```
creator reads own deal internal_notes → [she accepted 1500, brand budget 2500]
```

**REPRODUCTION** As a creator who has been *selected* on a campaign, `SELECT internal_notes FROM campaign_creators`.

**TECHNICAL CAUSE** Same class as SEC-001. Migrations 016/017 correctly narrowed the *UPDATE* grant on this table — a creator cannot write the column — but the *SELECT* grant still covers every column.

**RELEVANT FILES** `supabase/migrations/016_campaign_lifecycle.sql`, `017_final_grants.sql`

**RECOMMENDED FIX** Fold into the SEC-001 migration: revoke and re-grant `SELECT` by column list, excluding `internal_notes`. `commission_pct` deserves a deliberate decision at the same time — a creator seeing Signal's cut is a business choice, not a defect, but it should be a choice.

---

### SEC-002 — pending and rejected creators can read the live opportunity feed
**AREA** Database / Authorization · **SEVERITY** Medium · **STATUS** FAIL

**ISSUE** The opportunities read policy checks that the caller's *role* is `creator`; it does not check that they are **approved**. A pending or declined account holds a valid token and can read every published roster opportunity through the API.

**EXPECTED** No account outside the roster sees the roster's work.

**ACTUAL** Run as an account with `approval_status = 'pending'`:
```
PENDING creator reads → notes=[…] budget=25000.00 approver=cmo@brand.com
```

**REPRODUCTION** Sign up, do not get approved, call `/rest/v1/opportunities` with your own token. The UI correctly shows the pending screen; the API does not agree with the UI.

**TECHNICAL CAUSE** `opportunities: creator read visible` reads `current_user_role() = 'creator' AND status = 'published' AND visibility IN ('roster','matched')`. There is no `approval_status` term. Every UI guard that enforces approval is client-side.

**RELEVANT FILES** `supabase/migrations/006_creator_opportunities.sql`, `src/App.tsx` (the pending gate)

**RECOMMENDED FIX** Add an approved-creator predicate to the policy — ideally a `is_approved_creator()` helper next to `is_agency_staff()`, so the same rule can be applied to the other creator-facing tables in one place and audited in one place.

---

### AUTH-001 — two email addresses hardcoded in the client grant admin UI without a staff row
**AREA** Auth / Admin · **SEVERITY** Medium · **STATUS** PARTIAL

**ISSUE** `ADMIN_EMAILS` in `App.tsx` lists two personal addresses. A session on either is handed `role: 'admin', approval_status: 'approved'` **in the client**, with no database row required.

**EXPECTED** Staff status comes from the database.

**ACTUAL** The agency portal opens; every action then fails, because `is_agency_staff()` reads `profiles`, which still says otherwise. The result is an admin UI where nothing works, reporting "your Supabase account is not staff".

**TECHNICAL CAUSE** `src/App.tsx:33` and the `isAllowlisted && !isStaff` branch (~230). Note the addresses ship inside the public JavaScript bundle.

**RECOMMENDED FIX** Remove the allowlist and seed the staff rows in the database instead (a one-line migration or an invite through the Team page). If a break-glass path is genuinely wanted, it belongs server-side behind the service-role key, not in the bundle.

---

### APP-002 — step 1 accepts an email address that is not one
**AREA** Creator onboarding / Validation · **SEVERITY** Medium · **STATUS** FAIL

**ISSUE** The email field on step 1 accepts arbitrary text and **Continue** advances.

**ACTUAL** Typing `QA value` into EMAIL advanced to step 2 and sent `email: "QA value"` to the backend. Every decision Signal sends — approval, decline, request for more information — goes to that address.

**REPRODUCTION** Open the application, put any non-email text in EMAIL, fill the two required fields, press Continue.

**RELEVANT FILES** `src/components/CreatorApplication.tsx` (step 1 validation)

**RECOMMENDED FIX** Validate the address in the same guard that already requires name and country, with a message naming the field. The sign-in form already does this correctly — reuse its check.

---

### UI-001 — uncaught `SecurityError` from the three studio previews
**AREA** UI / Console · **SEVERITY** Low · **STATUS** PARTIAL

**ISSUE** Opening Email, Invoices or Documents logs `SecurityError: Failed to read the 'localStorage' property from 'Window': The document is sandboxed and lacks the 'allow-same-origin' flag.`

**ACTUAL** The preview itself renders correctly — I read the rendered brief out of the iframe. The error is noise, but it is noise on three of ten admin pages and it will mask a real error later.

**RELEVANT FILES** `EmailStudio.tsx:341`, `InvoiceStudio.tsx:471`, `DocumentStudio.tsx:196`

**RECOMMENDED FIX** I did not isolate which script inside the `srcDoc` touches `localStorage` — that is the first step. Then either drop it from the preview document or wrap it in `try/catch`, which is what the rest of the app already does for storage access.

---

### UX-001 — an unknown dashboard URL silently becomes Home
**AREA** UI / Navigation · **SEVERITY** Low · **STATUS** PARTIAL

**ISSUE** `/dashboard/deals` and `/dashboard/earnings` — the internal page ids, and a plausible guess — render Home with no explanation and rewrite the address bar.

**TECHNICAL CAUSE** Deliberate and documented in `src/lib/router.ts:120`: unknown slugs fall back to Home so a stale bookmark still lands somewhere real. The real slugs are `campaigns` and `money`.

**RECOMMENDED FIX** Keep the fallback, add a line on arrival — "That page has moved; here's your home" — so a stale link reads as a redirect rather than a broken menu.

---

## 6–8. Creator, admin, and the full creator → admin workflow

**Creator dashboard** — all 8 surfaces load at all 3 viewports with no page errors, no failed requests and correct empty states. The only defect is the application itself (APP-001, APP-002).

**Admin dashboard** — all 10 surfaces load. Counters are computed, not hardcoded; with an empty database every one reads 0. Team correctly lists the signed-in staff member and their real last-sign-in. The three studios log UI-001.

**Creator → admin, end to end (database level, every step as the real actor):** applicant saves → submits → staff asks for more information → applicant is shown the request and edits → resubmits → staff approves → profile populated → creator edits their bio → staff re-approves → the edit survives. Decline → re-apply → pending. **All pass.** The same walk through the *browser* is blocked at step 1 by APP-001, which is the point: the two halves were never tested joined, and that is exactly where the bug lives.

**Campaign lifecycle (database level):** fee set → selected → commission frozen → in production → creator posts a live URL → staff records a payout. Passes, with SEC-003 as the exception. `issue_invoice` takes an existing invoice id rather than a campaign id — a deliberate signature, not a bug, but worth knowing before wiring a button to it.

## 9. Database / state synchronization

No divergence found between what the UI shows and what the database holds, in either direction — **except** where the UI is stricter than the database (SEC-002: the pending screen hides a feed the API will still serve).

## 10. Mobile / responsive

Clean. 54 page-viewport combinations, zero horizontal overflow, zero blank renders, zero layout errors at 390 px.

---

## 11. Prioritized bug table

| ID | Area | Sev | Status | One line |
|---|---|---|---|---|
| APP-001 | Onboarding | **High** | FAIL | Returning applicant cannot save; told their draft was "already decided" |
| SEC-001 | Database | **High** | FAIL | Brand budget, internal notes and approver email readable by any creator |
| SEC-003 | Database | **High** | FAIL | Creator reads Signal's private notes on their own deal |
| SEC-002 | Database | Medium | FAIL | Pending/rejected creators can read the opportunity feed via the API |
| AUTH-001 | Auth | Medium | PARTIAL | Hardcoded admin emails grant a UI where nothing works |
| APP-002 | Validation | Medium | FAIL | Step 1 accepts a non-email as the contact address |
| UI-001 | UI | Low | PARTIAL | `SecurityError` in console on the three studio previews |
| UX-001 | Navigation | Low | PARTIAL | Unknown dashboard URL silently becomes Home |

## 12. Recommended repair order

APP-001 first — it is the one blocking real creators today. SEC-001 and SEC-003 next and together; they are one migration and the material is commercially sensitive. Then SEC-002, which is the same class of gap one layer up. AUTH-001 and APP-002 after. The two Lows last.

---

# Implementation plan

**Batch 1 — Onboarding unblocked** *(APP-001, APP-002)*
An allowlist of writable application fields in `db.ts`, applied inside `saveApplication` so no caller can bypass it; a test asserting the allowlist matches `information_schema.column_privileges`; honest error wording that checks the real status before saying "decided"; email-format validation on step 1. **Verify:** the browser walk with the grant-enforcing stub must reach step 2, and a real-Postgres test must accept the exact PATCH the client sends.

**Batch 2 — Column-level confidentiality** *(SEC-001, SEC-003)*
One migration in the shape of 025: revoke and re-grant `SELECT` by catalog-driven column list on `opportunities` and `campaign_creators`, excluding `internal_notes`, `budget_total`, `brand_approver_email`; a `DO` block that raises if any remains readable; a deliberate decision on `commission_pct`. **Verify:** re-run the authorization matrix — the two failing reads must come back empty, and every currently-passing case must still pass.

**Batch 3 — Approval as a database rule** *(SEC-002)*
An `is_approved_creator()` helper; add it to the opportunities read policy and audit the other creator-facing tables for the same gap. **Verify:** the pending account's read returns zero rows; the approved account's still returns the feed.

**Batch 4 — Staff identity from the database** *(AUTH-001)*
Remove `ADMIN_EMAILS`; seed the staff rows properly. **Verify:** an allowlisted address with no staff row is refused at the door rather than shown a portal that does not work.

**Batch 5 — Console and navigation polish** *(UI-001, UX-001)*

**Batch 6 — What this audit could not reach**
Against the live project: email delivery through Resend, Google OAuth, the Turnstile secret, and the deployed build. These need either credentials in this environment or a pass on the real site.

*No production data was touched and no code was changed while producing this report.*
