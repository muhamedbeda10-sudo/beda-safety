# نظام السلامة — الفحص الدوري ومخزن مهمات الوقاية

Factory safety web app for a transformer manufacturing plant. Two modules:

- **Module A — Periodic safety inspections:** QR-tagged equipment (fire extinguishers, first-aid boxes…), phone-camera scanning, per-type Arabic checklists, daily/weekly/monthly schedules with overdue tracking, printable QR labels.
- **Module B — PPE warehouse:** consumable/returnable items with size variants, stock-in / issue / return / adjust, minimum-stock alerts, printable issue slips.

- **Module C — HSE observations:** the walk-round HSE OBSERVATION report — shift/date/factory, auto report number (`<n> / <factory> / <year>`), up to 4 photos before and 4 after the corrective action (private bucket, signed URLs), immediate & corrective action, responsible + due date, distribution list, a 3×3 risk matrix (low / medium / high, generated server-side), open/closed with audit trail. Exports: report as PDF (print) or Excel with embedded photos, and the filtered register as Excel with a summary sheet. Permissions `observations.view` / `observations.edit`; delete is admin-only. Migration: `supabase/migrations/20261110_hse_observations.sql` (applied 2026-12-15).
- **Module D — Permit to work log:** one row per permit, auto-numbered `PTW-<year>-<0001>`; types of work (hot, height, confined space, electrical/isolation, lifting, excavation, cold, other), factory, location, contractor, performer, workers, issuer, validity window (≤ 14 days), precautions; open → closed (at hand-back) or cancelled (reason required), with audit trail. Expired-but-open permits are flagged on the log and the dashboard. Excel export of the filtered log. Permissions `permits.view` / `permits.edit`; delete is admin-only. SharePoint sync is not built yet.
- **Readings and new inspection categories:** checklist items can be a number (unit, min/max), a date (expiry) or a text note besides OK / Not OK; the server judges readings (out of range or past date → Not OK). New QR categories with ready checklists: first-aid box, lifting wire/sling (steel or fabric, SWL; a rejected wire needs a reason) and fire pump room — weekly by default. Department walk-rounds (BOS) can raise an observation linked to the department; the weekly BOS sheet lists them. Migration: `supabase/migrations/20261222_readings_categories_permits.sql` (applied 2026-12-22).

Arabic RTL UI, mobile-first, installable PWA.

## Stack

- React 19 + TypeScript + Vite 7 + Tailwind CSS 4, `vite-plugin-pwa`
- Supabase: PostgreSQL + Auth + RLS + Storage (project: `beda-safety`, ref `socufeafokfqmdawzqvl`, eu-central-1)
- `@zxing/browser` (QR scanning, lazy-loaded), `qrcode` (label generation)
- `@tanstack/react-query`, `react-router-dom`

## Getting started

```bash
npm install
npm run dev        # dev server on :5173
npm run build      # typecheck + production build (dist/)
npm run typecheck  # tsc only
```

`.env` (already configured):

```
VITE_SUPABASE_URL=https://socufeafokfqmdawzqvl.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
```

### First login (seeded admin)

- **Email:** muhamedbeda10@gmail.com
- **Password:** `BedaSafety#2026` — **غيّرها فورًا** from Supabase Dashboard → Authentication.

### Adding users

Create the account in Supabase Dashboard → Authentication → Add user (with a `name` in user metadata if desired). A trigger creates the profile automatically with role `inspector`; an admin then promotes the role from the **المستخدمون** page. Roles are never taken from client metadata.

## Roles

| Role | Access |
|---|---|
| `inspector` | scan + inspect, equipment & history |
| `storekeeper` | all PPE ops, PPE items & employees |
| `admin` | everything incl. types/checklists, users, reports |

Authorization is enforced by **RLS + SECURITY DEFINER functions** in Postgres. The UI guards are cosmetic only.

## Database design (summary)

- Master data is soft-deleted via `is_active` — history is never orphaned.
- `inspection_answers.item_text_snapshot` freezes the checklist text at inspection time (snapshotted **server-side** in `fn_submit_inspection`).
- `overall_result` is computed server-side (`fail` if any answer is `not_ok`).
- `next_due_date` advances inside `fn_submit_inspection` (+1d/+7d/+1mo from today Asia/Riyadh).
- `stock_movements` is the single source of stock truth (immutable — update/delete blocked by trigger). Current stock = `v_stock_levels` view.
- **Stock can never go negative:** a constraint trigger locks the variant row and re-checks the sum on every movement — including concurrent issues.
- `fn_issue_ppe` writes header + lines + negative movements in one transaction with deterministic lock ordering. `fn_return_ppe_line` re-stocks only `returned` (never `damaged`/`lost`), only returnable items, only lines still `issued`.
- `audit_log` rows are written by triggers for template/equipment changes, movements, issues/returns, and profile (role) changes. Readable by admin only.
- Direct API writes to `inspections`, `inspection_answers`, `ppe_issues`, `ppe_issue_lines`, and issue/return movements are impossible — no RLS insert policies exist; only the functions can write them.

Migrations live in Supabase (`initial_schema`, `functions_triggers_views`, `rls_policies_and_storage`, `security_hardening`).

## Deployment notes

- Host `dist/` anywhere static (Vercel/Netlify). **HTTPS is required** for the phone camera — the QR scanner won't run on plain HTTP (localhost is exempt).
- SPA fallback: route all paths to `index.html`.
- PWA: after deployment, "Add to Home Screen" installs the app (manifest + service worker are generated by the build).
- Recommended once in Supabase Dashboard: enable **leaked password protection** (Auth → Passwords), and disable public sign-ups if accounts should be admin-created only.

## v1 scope decisions (from the spec)

No offline mode; failed items are recorded only (no NCR workflow yet — schema is ready for it via `inspections`/`inspection_answers` FKs); employees entered manually (Excel import later); Arabic-only UI with strings centralized in `src/i18n/ar.ts` for future i18n.
