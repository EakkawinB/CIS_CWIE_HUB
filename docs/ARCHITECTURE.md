# CIS CWIE Hub — Architecture & Refactoring Governance

| Field | Value |
|---|---|
| Status | **W0 completed (documentation only)** — no source change |
| Baseline commit | `e6f6773` (branch `night`) |
| Backup branch | `backup/pre-refactor-20261106` (created at `e6f6773`, not checked out) |
| Checkpoint tag | `pre-refactor-baseline` (lightweight tag at `e6f6773`) |
| Documented | 2026-11-06 |
| Authority | This document governs Phase 3/4 refactoring. It does **not** authorise code changes by itself. |

> **Reading order:** §1 ownership/protection → §2 current state → §3 target state →
> §4 dependency rules → §5 duplicate map → §6 migration waves → §7 guard rails → §8 verification.

---

## 1. Ownership & protection map (highest priority rule)

| Area | Paths | Rule |
|---|---|---|
| **UI-layer editable — Landing Page** (exception revoked by owner, 2026-12-07) | `frontend/app/page.tsx`, `frontend/app/layout.tsx`, `frontend/src/components/{home-content,site-header,hero,landing-sections,announcements,upcoming-events,eligibility-checker,counter,motion-primitives,login-page-sidebar,loading-screen,language-switcher}.tsx` | UI/UX (unslop) may change appearance per the Phase 1 Design System; auth/session behaviour unchanged. Implemented in `afd52e6`. |
| **UI-layer editable — Login / OTP / auth** (exception revoked by owner, 2026-12-07) | `frontend/app/login/page.tsx`, `frontend/app/login/sso/page.tsx`, `frontend/src/components/{login-card,otp-verification,LanguageSwitcher}.tsx` | UI/UX (unslop) may change appearance; **no change to auth flow, token/storage keys, or auth copy** — enforced as className-only edits (`login-card.tsx`, `otp-verification.tsx` in `afd52e6`). SSO callback surface added in `92bfdc6`. |
| **PROTECTED — ownership unknown (teammate)** | `frontend/src/views/**` (36 files), `frontend/src/components/{Student,Advisor,Mentor,Staff}Portal.tsx`, `frontend/src/types.ts`, `frontend/src/types/company.ts`, **`frontend/src/services/api.ts`** | Read / analyse / propose only. No edit, move, rename, delete or import change. |
| **FROZEN** | `frontend/app/{student,advisor,mentor,staff}/page.tsx` (the `next/dynamic` bridge) | Temporary by decision; removed only after every dependency is migrated **and** tested. |
| **PROTECTED by instruction** | `backend/alembic/**`, DB schema, request/response shapes in `backend/app/schemas/**`, `backend/app/routers/auth.py`, `backend/app/services/otp_service.py` | No schema, migration, API-contract, auth or OTP change. |
| **Governed — explicit approval per change** | `frontend/lib/**`, `frontend/app/dashboard/**`, `frontend/app/unauthorized/**`, `frontend/next.config.mjs`, `frontend/tsconfig.json`, `frontend/package.json`, non-auth `backend/app/**` | Small, isolated, tested, one module per commit. |

**Default rule: if ownership is uncertain, the file is protected.**

---

## 2. Current architecture (verified at `e6f6773`)

Two application generations coexist.

```
frontend/
├─ app/         Next.js 16 App Router — PRIMARY (package.json: next dev/build/start)
│  ├─ layout.tsx → LanguageProvider → AuthProvider
│  ├─ page.tsx → components/home-content            (Landing, PROTECTED)
│  ├─ login/page.tsx → login-card + otp-verification (Login, PROTECTED)
│  ├─ dashboard/{layout,page}.tsx                    (admin area, requiredRole="admin")
│  ├─ unauthorized/page.tsx
│  └─ {student|advisor|mentor|staff}/page.tsx        (FROZEN bridge)
│        └─ next/dynamic(ssr:false) → src/components/*Portal
├─ lib/         Next-generation shared platform
│  ├─ api.ts            fetch client, token key `cis_cwie_token`
│  ├─ auth-context.tsx  AuthProvider (`cis_cwie_auth` + `cis_cwie_token`)
│  ├─ rbac.ts           hand-maintained mirror of backend/app/core/rbac.py
│  ├─ language-context.tsx / translations.ts / i18n.ts / utils.ts
│  └─ i18n/index.ts + i18n/locales/**   DEAD (0 importers)
└─ src/         SPA generation — partially live via the bridge
   ├─ main.tsx + App.tsx + index.html + vite.config.js   DEAD (unbuildable)
   ├─ components/*Portal.tsx                             LIVE via bridge
   ├─ components/{LandingPage,LoginPage,WorkspaceSync}.tsx  reachable only from dead App.tsx
   ├─ services/api.ts   axios client, token key `access_token`, hardcoded 127.0.0.1:8000
   ├─ types.ts, types/company.ts
   └─ views/{student,advisor,mentor,staff}/**            PROTECTED
```

Frontend UI standard (since Phase 1 UI/UX Unslop, branch `fix/cwie-test02-findings`,
commits `51a2d3d..e465d26`): all dashboard surfaces use the shared design system —
tokens in `app/globals.css` (`--color-warning/success/info`, `--font-thai` = Noto Sans Thai,
radius scale derived from `--radius: 0.85rem`, reduced-motion block `.dashboard-motion`),
shared primitives in `src/components/dashboard/dashboard-primitives.tsx`, and enum
localisation via `enum-format.ts` (`formatEnumValue`) — raw enum values must not appear
in the UI. Landing/Login follow the same UI standard under the owner-issued UI-layer
exception of 2026-12-07 (see §1); auth flow and storage keys remain protected.

```
backend/
├─ app/main.py      FastAPI app, 12 routers, 34 paths (verified via OpenAPI)
├─ app/routers/     thin handlers; require_role(...) on every protected route
├─ app/services/    business logic (application lifecycle, advisor assignment, OTP, email, storage)
├─ app/models/      SQLAlchemy ORM
├─ app/schemas/     Pydantic v2 I/O
├─ app/core/        config, security(JWT), dependencies, identity, rbac, redis, exceptions(DEAD)
├─ app/crud/        EMPTY directory
└─ alembic/         13 migrations — 2 roots, 4 heads (BROKEN, see §9)
```

Verified backend layering: `routers → services → models`, `schemas` for I/O, `core` for
cross-cutting concerns. No repository layer exists and none is planned.

---

## 3. Target architecture (direction only — migration is gated)

Keep the Next.js App Router as the single primary application.
`src/**` becomes a **legacy quarantine** that only shrinks over time.

```
frontend/
├─ app/          routing only — no business logic        (FROZEN except approved work)
├─ lib/          platform layer (@/lib/*)
│   ├─ api/          client.ts + errors.ts   (one transport, one error model)
│   ├─ auth/         session.ts              (one token key, one storage adapter)
│   ├─ rbac.ts       (keep; mirrors backend)
│   ├─ translations.ts + i18n.ts             (one accessor, one init)
│   └─ utils.ts, format.ts (new), config.ts (new)
├─ features/     feature-based modules (NEW code only)
│   ├─ auth/  student-portal/  advisor-portal/  mentor-portal/  staff-portal/
│   └─ internal/  (companies, positions, applications, documents, assignments)
├─ components/   shared presentational only (existing path: src/components)
└─ src/          LEGACY — see frontend/src/LEGACY.md
```

**Non-goals (explicitly rejected):** changing routing; merging the Alembic heads; adding a
repository layer; adding a state/data library; adding a validation library; replacing the
design system; deleting Landing/Login components.

---

## 4. Dependency rules (the enforceable contract)

| ID | Rule |
|---|---|
| R1 | `app/**` may import `features/**`, `lib/**`, `components/**`. Never `src/**` — except the 4 frozen bridge routes. |
| R2 | `features/<a>/**` may import `lib/**`, `components/**`, and its own subtree. Never `features/<b>/**`. |
| R3 | `lib/**` imports `lib/**` only. No React components, no `features`, no `src`. |
| R4 | `components/**` is presentation-only: props in, events out. No API calls. |
| R5 | `src/**` is frozen: inbound imports (bridge) allowed; outbound edits forbidden. |
| R6 | No new file may be created under `src/**`. |
| R7 | One commit per module; each commit must pass the §8 gates. |

Enforcement is manual today (no new tooling approved). The rules remain checkable with
the tools already in the environment; a linter may be proposed later, separately.

---

## 5. Duplicate-code map (single source of truth per concern)

| Concern | Canonical home (proposed) | Currently duplicated at | Wave |
|---|---|---|---|
| API transport | `lib/api/client.ts` | `lib/api.ts` (fetch) · **`src/services/api.ts`** (axios, PROTECTED) | W2 |
| API error model | `lib/api/errors.ts` | `lib/api.ts:36-62` · `LoginPage.tsx:25-40` · `getApiErrorStatus()` | W2 |
| Session / token | `lib/auth/session.ts` | `lib/api.ts:30` · `lib/auth-context.tsx:25-26` · **`src/services/api.ts:16`** | W2 |
| Logout | `lib/auth/logout.ts` | 4 bridge routes (**divergent**: student clears 1 key, others clear 3) | W3 (needs bridge exception) |
| Role model | `lib/rbac.ts` ↔ `backend/app/core/rbac.py` | 2 hand-maintained copies (aliases `teacher`/`adviser`) | later |
| Display name | `lib/format.ts` | `core/identity.py:138` · `advisor_assignment_service.py:29` | W3 |
| Date formatting | `lib/format.ts` | `AdvisorStudents.displayDate` · `StudentMatchingStatusLive.displayDate` | W3 |
| i18n | `lib/translations.ts` (keep) | `lib/i18n/index.ts` + `locales/**` (DEAD) · 2 persistence keys | W1 |
| Route guard | `src/components/protected-route.tsx` (active) | `lib/protected-route.tsx` (DEAD — proven by `tsc`) | W1 |
| Domain DTOs | one shared type per resource | `backend/app/schemas/**` · `src/services/api.ts` DTOs · `src/types.ts` models | later |
| Mock data | out of `src/types.ts` | `MOCK_*` consumed by 5 portal/workspace files | later |

---

## 6. Migration waves (each independently revertible)

| Wave | Content | Touches protected files? | Status |
|---|---|---|---|
| **W0** | backup branch + tag + this doc + `frontend/src/LEGACY.md` + baseline capture | No | ✅ **DONE** |
| W1 | Quarantine confirmed-dead files (header/annotation + `docs/` list). **No deletion, no move.** | No | ⏸ awaiting approval |
| W2 | `lib/auth/session.ts` + `lib/api/errors.ts`; single token key (fixes the 401 defect) | `src/services/api.ts` is PROTECTED → needs explicit approval | ⏸ |
| W3 | `lib/format.ts`, `lib/auth/logout.ts`; de-duplicate bridge logout | Bridge is FROZEN → needs explicit exception | ⏸ |
| W4 | `features/` scaffold for **new** code only | No | ⏸ |
| W5+ | `src/views/**` migration — **one file per commit**, only file-by-file after ownership release | Yes | ⏸ |

**Never in any wave:** schema changes, new Alembic migrations, merging migration heads,
API request/response shape changes, auth/OTP changes, Landing/Login changes, file deletion.

---

## 7. Guard rails (apply to every future change)

1. Verify `git status` + HEAD **before** touching anything; never discard user work.
2. Never run `git reset --hard`, `git clean -fd`, `git checkout -- .`, `git restore .`.
3. Never overwrite an existing file; check existence first (`Test-Path`).
4. One module per commit; commit only after its gates pass.
5. Rollback = `git revert <sha>` of the single wave commit.
6. DB credentials, connection strings and deployment config are out of scope.
7. If ownership is uncertain → protect the file → ask.

---

## 8. Verification gates (existing tools only — no new dependencies)

```powershell
# 1) Frontend type check (redirect build info out of the repo)
cd frontend
npx tsc --noEmit --tsBuildInfoFile "$env:TEMP\tsc-base.tsbuildinfo"
#   BASELINE at e6f6773: exactly 2 errors (both pre-existing, both known)
#     app/login/page.tsx(20,13)  TS2741  LoadingScreen missing `onComplete`
#     src/App.tsx(14,26)         TS2307  missing ./components/DesignSystem

# 2) Backend import + route count
cd backend
.\venv\Scripts\python.exe -B -c "import app.main; print(len(app.main.app.openapi()['paths']))"
#   BASELINE: 34, exit 0

# 3) Backend unit baseline — explicit SAFE list (unittest; pytest is NOT installed)
.\venv\Scripts\python.exe -B -m unittest `
  tests.test_rbac tests.test_application_schema tests.test_application_source_contract `
  tests.test_advisor_assignment_source_contract tests.test_advisor_assignment_behavior `
  tests.test_application_attendance_transitions tests.test_staff_application_display -v
```

**Do NOT run** `tests/test_db.py`, `tests/test_api_endpoints.py`, `tests/test_integration.py`:
they call `exit(1)` at import, require `requests`/`psycopg2`, or hit a **live** server and the
**production** database. They must never be pointed at production data.

**Manual smoke matrix** (required for any wave touching auth or a route): Landing renders ·
`/login` renders · OTP request → e-mail → verify → role redirect · each role dashboard loads ·
unauthenticated `/student` redirects to `/login` · wrong-role access lands on `/unauthorized`.

**Known testing gaps (proposals only, nothing installed):**
`pytest` + `httpx` for `TestClient` API tests; a browser E2E runner for the 6 golden paths;
a dependency-rule checker. All require separate approval.

---

## 9. Known-defect register (from Phase 1 + Phase 2 audit — none fixed yet)

| ID | Sev | Defect | Location | Blocked by |
|---|---|---|---|---|
| C-1 | 🔴 | Live Supabase credential committed in repo (password **not** reproduced here) | `backend/alembic.ini:89` | owner rotates credentials externally |
| C-2 | 🔴 | Alembic: 2 roots, 4 heads, duplicate `001`/`002` → `upgrade head` impossible | `backend/alembic/versions/**` | migrations out of scope |
| C-3 | 🔴 | Two ORM classes for table `student_applications`, incompatible columns | `models/application.py:32` + `models/student_application.py:10` | schema/model change |
| C-4 | 🔴 | Login writes `cis_cwie_token`; portals read `access_token` → dashboards call the API unauthenticated | `src/components/login-card.tsx:189` vs `src/services/api.ts:16` | **`src/services/api.ts` is PROTECTED** |
| C-5 | 🔴 | Storage settings `SUPABASE_URL/SECRET_KEY/STORAGE_BUCKET` absent from `config.py` and `.env` → resume upload/download 500 | `services/storage_service.py:7-26` | config change |
| C-6 | 🔴 | `supabase` imported at startup but missing from `requirements.txt` | `backend/requirements.txt` | dependency change |
| C-7 | 🔴 | Second (Vite) frontend unbuildable: `index.html` → `/src/main.jsx`; missing `DesignSystem`; vite deps absent | `frontend/index.html:11`, `src/App.tsx:14` | quarantine only |
| H-1 | 🟠 | `typescript.ignoreBuildErrors: true` masks 2 real errors | `next.config.mjs:3-5` | config change |
| H-3 | 🟠 | Redis failure at startup is swallowed → `/auth/request-otp` returns 500 not 502 | `app/core/redis.py:19-23`, `otp_service.py:38` | auth/OTP out of scope |
| H-4 | 🟠 | OTP stored in plaintext in a column named `otp_hash` | `models/otp.py:41-46` | schema out of scope |
| H-5 | 🟠 | Test stack unusable (`pytest` absent; 3 files are live/script tests) | `backend/tests/**` | dependency approval |
| H-6 | 🟠 | `npm run lint` cannot run (no ESLint config, not installed) | `package.json:9` | dependency approval |
| H-7 | 🟠 | Two login implementations drift apart | `login-card.tsx` vs `LoginPage.tsx` | protected |
| P2-19 | 🟠 | No dialog/live-region semantics app-wide (0 matches / 203 files) | `otp-verification.tsx` etc. | protected (auth UI) |
| P2-27 | 🟠 | Advisor picker filters `role == "advisor"` literally, bypassing RBAC alias normalization | `advisor_assignment_service.py:130` | backend change |
| P2-29 | 🟡 | OTP e-mail claims 5-minute expiry (TTL is 180 s); `dir="rtl"`; Thai role gaps | `email_service.py:41,171` | backend change |
| M-1..M-15,L-1..L-9 | 🟡/🔵 | See Phase 1 §5 and Phase 2 §2.4 | — | — |

---

## 10. Change log for this document

| Date | Change | Author |
|---|---|---|
| 2026-11-06 | Created in W0. Documents architecture, ownership, dependency rules, duplicate map, waves, guard rails, gates and the defect register. **No source code changed.** | Refactor audit |

---

## 11. ⚠️ Repository note: this file is currently git-ignored

Root `.gitignore:8` contains `*.md` (with only `!README.md` negated), so **all** new
markdown files — including this one and `frontend/src/LEGACY.md` — are invisible to
`git status` and cannot be committed without extra action.

To version-control this documentation, one of the following is required (**not done — needs
your approval**):

- **A (recommended):** add to root `.gitignore`:
  ```
  !docs/
  !docs/ARCHITECTURE.md
  !frontend/src/LEGACY.md
  ```
  (`!docs/` must precede the file negations; a negated file inside an ignored *file*
  pattern still works because `*.md` matches files, not directories.)
- **B:** `git add -f docs/ARCHITECTURE.md frontend/src/LEGACY.md` (stages them without
  changing `.gitignore`, but future edits stay invisible).
- **C:** accept them as local-only working notes and keep the change log out of git.

Until you choose, both files exist on disk only and are **not** part of the
`backup/pre-refactor-20261106` checkpoint (which is exactly `e6f6773`).

