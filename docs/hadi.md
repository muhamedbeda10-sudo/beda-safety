# Hadi in Linkmisr Safety

The check of the gates, `hadi-gate`, was taken out on 2026-12-26 at the owner's word. The application uses `hadi-ui` 0.17.5 (`vendor/`), the look only: `adopt.css` and `fonts.css`, none of its components. Way: existing. Last piece: the last row of Batches.
Faults looked at: H004.
Newest seen: 0.17.6. Its repair is in `DataTable`, which this application does not use; `/report` and `/store/report` print whole. It comes with the next update.
How it is tried and released: `docs/release.md`. The line: `docs/line/`, the record `hadi-gate` wrote; it stays as it is, and no new piece is opened in it. Not written yet: `docs/product.md`, `docs/design.md`, `docs/system.md`, `docs/tasks/`, `docs/asks.md`. The tests: `docs/tests.md`.

## How a change is merged

- A merge into `main` goes straight to the factory.
- Before it: `npm run typecheck`, `npm run build` and the tests pass, the change was tried on the local version as every role it concerns, on phone and desk size, and someone who did not build it reviewed it. What is looked at and what stops a release: `docs/release.md`.
- The checks `Vercel`, `Rules and permissions` and `Screens` ended well on the very version that is merged: the build with the types, and the tests (`docs/tests.md`). They run on every push to a pull request. Nothing holds the merge button when they did not, so they are looked at each time.
- Deleting data, permissions, a new cost, a changed rule or calculation, a step with no way back and the plan of large work wait for the owner's own word on that very change, and so does what cannot be tried here, listed at the top of `docs/release.md`. No program asks for it any more, so whoever merges looks for it and writes in the pull request where it was said.
- A change to the database is put on the factory's database after that word and just before the merge, and works with the version that runs before it.
- Nothing is tried or written on the previews the host makes for each change: they do not count as apart from the real data.
- Every change adds its row to Batches, with the version to go back to.
- To go back: the host's own way back to the version before, then a pull request that reverts the change, so that `main` says what runs. After its own way back the host stops releasing new merges by itself: promote the reverted version by hand once it is built, and see that the next merge goes out.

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
| 2026-12-26 | `hadi-gate` is taken out: the check, its settings and its workflow. The tests, the build and the independent review stay. It says yes to no other open pull request | Keeping it, or renewing it at the end as decided on 2026-12-24 | Said by the owner: «شيل الفحص من الاتنين» |
| 2026-12-26 | Tests that run by themselves on every pull request, on what the application does today, before its screens change | | Asked by the owner: «ضيف اختبارات للسلامة» |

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
| L008 | The waste section: companies, pickups, the three monthly forms, Excel, and the phone's bar of five. One migration, `20261226_waste.sql`, put on the factory's database after the owner's word and just before the merge. It only adds; the way back is written in it | `caa9f8e` |
| L010 | The lists a new wire and a new pump room start with, from the department's forms F-HSE-06-17 and F-HSE-07-02; the safe working load as a number and a unit. No migration, and no list of a registered unit changes | `caa9f8e` |
| L011 | What a new first-aid box starts with, by factory, from form F-HSE-07-11, and "Missing" for a dated thing; an observation from an item answered Not OK; the permits log with the department's 14 columns as a second sheet. One migration, `20261227_first_aid_missing_item.sql`: one function takes one more answer; the way back is written in it | `caa9f8e` |
| L014 | The second press of a double one (`src/lib/secondPress.ts`), the question before a store request is handed over, Cancel in the box for the reason. No migration | `829006c` |
| L015 | A code for each factory's gate and the page it opens. No migration and no change of permissions. Goes out on the owner's word; a real printed label and a real camera are the owner's to try | `caa9f8e` |
| L016 | `hadi-gate` taken out: `.github/hadi-gate.mjs`, `.github/hadi-gate.json`, `.github/workflows/hadi-gate.yml`. No code of the application and no migration | `5503f16` |
| L012 | A deleted inspection leaves a line in the audit log: who deleted it and when, with the inspection's own row, without its answers. No screen shows the log. No code of the application. One migration, `20261228_inspection_delete_log.sql`, put on the factory's database after the owner's word and just before the merge; it changes no existing row and no permission, and the way back is written in it | `c38199d` |
| L013 | The papers of the waste companies: files in a closed place, a newer file beside the older, a warning before the end. One migration, `20261229_waste_papers.sql`, put on the factory's database after the owner's word and just before the merge. It only adds and gives nobody a permission; the way back is written in it | `af66ff2` |
| Tests | `tests/`, their workflow and settings, five development packages. No code of the application, no migration; the built application is the same byte for byte | `94bfe00` |
