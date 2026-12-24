# Hadi in Linkmisr Safety

Hadi 0.15.1 for the check of the gates. The application itself uses `hadi-ui` 0.5.2 (`vendor/`), the look only. Way: existing. Station now: none open.
The line: `docs/line/`, written by `hadi-gate` when the first piece is opened. Not written yet: `docs/product.md`, `docs/design.md`, `docs/system.md`, `docs/tasks/`, `docs/tests.md`, `docs/asks.md`.

## How a change is merged

- A merge into `main` goes straight to the factory.
- Every change to the code is a piece, opened before the code is written: `node .github/hadi-gate.mjs new "<name>" --way short` (or `page`, `repair`, `existing`), then each step when it happens. Papers alone (`docs/`, `.md`) need no piece.
- A piece that is not `short` also needs `docs/asks.md` and the papers its stations name. The first such piece writes them.
- Merge with `node .github/hadi-gate.mjs merge <number>` and in no other way, from the change after the one that put the check in: the repository is private on a free plan, so GitHub has no rule that locks the merge button. Pressed by hand, the button still merges, and the run on `main` turns red afterwards.
- The check runs on GitHub Actions. On 2026-12-24 GitHub did not start its first run: "recent account payments have failed or your spending limit needs to be increased". While Actions does not start, no result is written, `merge` refuses whole changes too, and nothing on `main` tells of a merge that went past the gates.
- A run that was cancelled by a newer one makes `merge` refuse: run it again on GitHub.
- The checks of the application are `npm run typecheck` and `npm run build`. `hadi-gate` does not run them: it reads the record only.
- To renew the check: `init` again from a newer Hadi, by the short way, with a `decide permission` that names `hadi-gate`.

## Decisions

| Date | Decided | Refused | Why |
|---|---|---|---|
| 2026-12-23 | The Hadi look on every screen, `hadi-ui` 0.5.2 | | Asked by the owner. Go back to: `5e46b9a` |
| 2026-12-24 | `hadi-gate` is put in; the yes that counts is `muhamedbeda10-sudo` | | Asked by the owner |
| 2026-12-24 | assumed: no `--go-on` | | The owner's rule is to agree once to the plan, not to go on without asking |
| 2026-12-24 | assumed: no `--stop` in Claude Code | | The request was the check before a merge only |

## Batches

| Batch | Holds | Go back to |
|---|---|---|
| `hadi-gate` | The check, its settings, its workflow, this record. No code of the application | `8b25310` |
