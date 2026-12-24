# Hadi in Linkmisr Safety

Hadi 0.17.1 for the check of the gates. The application itself uses `hadi-ui` 0.17.5 (`vendor/`), the look only: `adopt.css` and `fonts.css`, none of its components. Way: existing. Station now: see the last file in `docs/line/`.
Faults looked at: H004.
Newest seen: 0.17.6. Its repair is in `DataTable`, which this application does not use; `/report` and `/store/report` print whole. It comes with the next update.
How it is tried and released: `docs/release.md`. The line: `docs/line/`, written by `hadi-gate` when the first piece is opened. Not written yet: `docs/product.md`, `docs/design.md`, `docs/system.md`, `docs/tasks/`, `docs/tests.md`, `docs/asks.md`.

## How a change is merged

- A merge into `main` goes straight to the factory.
- Every change to the code is a piece, opened before the code is written: `node .github/hadi-gate.mjs new "<name>" --way short` (or `page`, `repair`, `existing`), then each step when it happens. Papers alone (`docs/`, `.md`) need no piece.
- A piece that is not `short` also needs `docs/asks.md` and the papers its stations name. The first such piece writes them.
- Merge with `node .github/hadi-gate.mjs merge <number>` and in no other way, from the change after the one that put the check in. No rule of the repository locks the merge button (2026-12-24). Pressed by hand it still merges, and the run on `main` turns red afterwards.
- The check runs on GitHub Actions, set with `--public`: on `pull_request`, since GitHub blocks `pull_request_target` in public repositories by default. A change could rewrite its own judge that way, so any change under `.github/` is looked at by a person.
- When the repository is made private: `init --public no` puts back `pull_request_target`, so that a change is judged by the copy on `main` again. That is a change to the check and needs the owner's comment. GitHub Actions has to be able to run on the account first: while it does not, no result is written, and `merge` refuses whole changes too.
- Nothing is tried or written on the previews the host makes for each change: they do not count as apart from the real data.
- A run that was cancelled holds `merge` back only until a newer run of the same name has ended well.
- To go back: a branch from `main`, `node .github/hadi-gate.mjs back <version>`, commit, `check`, merge. The code goes back, the papers stay. When people are held up and the build did not run: `merge <number> --unchecked "<what is broken>"`. A build that failed still holds it, a fault of the host too.
- `merge` asks that the check `Vercel` ended well on the very version: it is the build, `npm run build` with the types, and it runs on every push, papers too.
- The checks of the application are `npm run typecheck` and `npm run build`. `hadi-gate` does not run them: it reads the record only.
- To renew the check: `init` again from a newer Hadi, by the short way, with a `decide permission` that names `hadi-gate`.

## Decisions

| Date | Decided | Refused | Why |
|---|---|---|---|
| 2026-12-23 | The Hadi look on every screen, `hadi-ui` 0.5.2 | | Asked by the owner. Go back to: `5e46b9a` |
| 2026-12-24 | `hadi-gate` is put in; the yes that counts is `muhamedbeda10-sudo` | | Asked by the owner |
| 2026-12-24 | A change that was tried apart from the factory's data, reviewed by another and failed nothing is released without waiting. Deleting, permissions, cost, a changed rule or calculation and the plan of large work still wait for the owner | | Said by the owner |
| 2026-12-24 | The repository stays public | Private, with its cost | Said by the owner |
| 2026-12-24 | Coverage in the daily report: units working now that were inspected in the days shown, over all units working now | Counting a unit that was stopped after its inspection | It went over 100%. Asked by the owner |
| 2026-12-24 | The delete button of a unit goes away: a unit is stopped (`is_active`) and keeps its inspections. Whoever may save an inspection may upload its photo | Deleting a unit with its history | Asked by the owner: "صلّح الصورة والمسح" |
| 2026-12-24 | Risk assessments: writing apart from approving. Managers approve, and whoever the owner names (`risk.approve`); nobody approves what they wrote; a change after sending or approving takes it back to writing | One permission for both, as before | Approved by the owner: «موافق على الأربعة» |
| 2026-12-24 | The accounts that record observations also issue work permits | Managers only | The same yes |
| 2026-12-24 | A rejected wire leaves service by itself, and comes back only with a passing check by someone who manages equipment | It stayed in use until its next date | The same yes |
| 2026-12-24 | Waste: the accounts that record observations record pickups (`waste.view`, `waste.edit`); companies, and contracts later, are for managers and whoever the owner names (`waste.docs`, given to nobody yet). An ended licence warns and asks why, it does not block | Blocking the truck | Approved by the owner: «موافق على الأربعة», and the plan's recommendations |
| 2026-12-24 | The unit is written with each quantity and never guessed: the department's forms name none, except kilograms for the clinic. The safety department is asked | A fixed unit for each kind | A guessed unit makes a wrong total |
| 2026-12-24 | No backup of the database for now | A free nightly copy | Said by the owner: «من غير نسخ دلوقتي» |
| 2026-12-24 | `hadi-ui` 0.17.3 in place of 0.5.2, the look stays as it was. The check of the gates stays on 0.17.1 until its one renewal at the end | | Hadi 0.17.3 went out; the owner said the check is renewed once, at the end |
| 2026-12-24 | Handing over a store request asks first. Cancel in the box for the reason stops the rejecting or cancelling. The second press on what closes a window does nothing | Leaving them, or the store requests alone | Chosen by the owner: «صلّح التلاتة» |
| 2026-12-24 | assumed: no `--go-on` | | Releasing by itself is about the merge; the plan of large work still waits for the owner |
| 2026-12-24 | assumed: no `--stop` in Claude Code | | The request was the check before a merge only |

## Batches

| Batch | Holds | Go back to |
|---|---|---|
| `hadi-gate` | The check, its settings, its workflow, this record. No code of the application | `8b25310` |
| L002 | Coverage in the daily report counts working equipment only, above and below. The first login is taken out of `README.md` | `b6539be` |
| L003 | `hadi-gate` renewed from Hadi 0.16.0 to 0.17.1: the check, its workflow and one new setting, the build `merge` asks for | `99fa82f` |
| L004 | The photo of an inspection, a unit is stopped and not deleted, the filter Inactive in the list. One migration, `20261224_inspection_photo_upload_and_stop_equipment.sql`: put on the factory's database after the owner's yes and just before the merge. How to take it back is written in it | `67efd72` |
| L005 | Risk: write, send, approve or return. Permits for those who record observations. A rejected wire out of service. An unfinished inspection refused in the database. One migration, `20261225_risk_approval_permits_wires.sql`, put on the factory's database after the owner's yes and just before the merge; it changes no existing row, and the way back is written in it | `d812bef` |
| L006 | The library `hadi-ui` from 0.5.2 to 0.17.3. No code of the application and no migration. The faults repaired in 0.17.3 (a press through the message, a double press, the focus) are in components the application does not use | `89f037f` |
| L007 | The library `hadi-ui` from 0.17.3 to 0.17.5. `adopt.css` and `fonts.css` are the same files in both, so the built application is the same byte for byte. No code of the application and no migration | `d7fd8fe` |
| L009 | The home page starts with what waits for the person, then the week's rounds for each factory. No migration | `d72f584` |
| L008 | The waste section: companies, pickups, the three monthly forms, Excel, and the phone's bar of five. One migration, `20261226_waste.sql`, put on the factory's database after the owner's comment and just before the merge. It only adds; the way back is written in it | `5503f16` |
| L010 | The lists a new wire and a new pump room start with, from the department's forms F-HSE-06-17 and F-HSE-07-02; the safe working load as a number and a unit. No migration, and no list of a registered unit changes | `5503f16` |
| L011 | What a new first-aid box starts with, by factory, from form F-HSE-07-11, and "Missing" for a dated thing; an observation from an item answered Not OK; the permits log with the department's 14 columns as a second sheet. One migration, `20261227_first_aid_missing_item.sql`: one function takes one more answer; the way back is written in it | `5503f16` |
| L014 | The second press of a double one (`src/lib/secondPress.ts`), the question before a store request is handed over, Cancel in the box for the reason. No migration | `829006c` |
| L015 | A code for each factory's gate and the page it opens. No migration and no change of permissions. Goes out on the owner's word; a real printed label and a real camera are the owner's to try | `5503f16` |
