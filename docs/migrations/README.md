# Migration Briefs — `src/views/**` → `features/**`

| Field | Value |
|---|---|
| Status | **DOCUMENTATION ONLY.** No migration executed. No file moved. |
| Baseline | `e6f6773` · tag `pre-refactor-baseline` · branch `backup/pre-refactor-20261106` |
| Scope | `frontend/src/views/**` (36 files) — all **PROTECTED / ownership unknown** |
| Undertaken | 2026-11-06 |
| Authority | Every brief is a *proposal*. Execution requires per-file written approval. |

Each brief contains the seven mandatory sections:

1. Original file path
2. Proposed destination
3. Dependencies
4. Import relationships
5. Existing functionality to preserve
6. Potential breaking changes
7. Required regression tests
8. Rollback procedure

---

## Migration order (proposed, lowest risk first)

Ordering rule: fewest inbound imports → no `../../services/api` → no cross-view imports
→ smallest file. The first file must be one you can verify by eye.

| # | Brief | File | Size | Deps risk | Inbound imports | State |
|---|---|---|---|---|---|---|
| 1 | [`001-student-documents.md`](./001-student-documents.md) | `views/student/StudentDocuments.tsx` | 7.2 KB | none (no `types`, no `api`) | 1 (`StudentPortal.tsx:17`) | 📝 brief ready |
| 2 | — | `views/mentor/MentorProfile.tsx` | 8.1 KB | none | 1 (`MentorPortal.tsx`) | not drafted |
| 3 | — | `views/advisor/AdvisorProfile.tsx` | 9.0 KB | none | 1 (`AdvisorPortal.tsx`) | not drafted |
| 4 | — | `views/staff/StaffProfile.tsx` | 18.2 KB | none | 1 (`StaffPortal.tsx`) | not drafted |
| 5 | — | `views/student/StudentExamination.tsx` | 8.4 KB | `../../types` | 1 | not drafted |
| 6 | — | `views/advisor/AdvisorCoopVisit.tsx` | 10.1 KB | `../../types` | 1 | not drafted |
| … | — | remaining 30 files, incl. `StaffCompanies.tsx` (77 KB) **last** | | `types` + `services/api` + cross-view | 1–2 | not drafted |

Files **excluded** from migration (dead, quarantine only, never delete):
`views/student/StudentMatchingStatus.tsx`, `views/student/StudentProfile.tsx`.

---

## Standing rules for every brief

1. One file, one commit. Never batch.
2. Prefer the **re-export shim** strategy: create the new file, then make the old path a
   one-line re-export. Zero importers change; the bridge keeps working; rollback = revert.
3. Never touch the importer's behaviour (`*Portal.tsx` are PROTECTED).
4. Preserve prop names, exported type names, Tailwind classes, i18n strings and
   localStorage keys **verbatim**.
5. Preserve `'use client'` boundaries: if the original has none but uses hooks, add it at
   the new location.
6. No API payload, route, auth or DB change.
7. Gates from `docs/ARCHITECTURE.md` §8 must pass, plus the brief's own test list.
8. If any step would rename/delete a protected file → stop and ask.

---

## Version control note

`docs/**/*.md` is currently ignored by root `.gitignore:8` (`*.md`). These briefs exist on
disk only until you choose an option in `docs/ARCHITECTURE.md` §11.
