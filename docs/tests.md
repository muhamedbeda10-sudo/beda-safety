# The tests

They hold what the application does today, so that a change to its screens or its rules cannot change that unseen. Every expected result was worked out by hand first, and not copied from what the application answered.

They run on GitHub on every pull request (`.github/workflows/tests.yml`): **Rules and permissions** and **Screens**. Both have to be green on the very version that is merged. Nothing holds the merge button when they are not, so it is looked at each time (`docs/hadi.md`, "How a change is merged").

## Apart from the factory

The database is built from nothing out of `supabase/migrations/`, on the machine that tests. On GitHub it is thrown away with that machine; here two databases, `safety_test_base` and `safety_test_screens`, stay until the next run builds them again. The people and rows in it are made up; only the risk templates and the notes of past updates come from the migrations themselves. The address is fixed to that same machine in `tests/db/build.ts` and there is no setting for another; the workflow is given no secret. The repository is public: no real name, code or figure goes into a test.

## Run them here

```
npm run test:db        # once: starts an empty database server, with Docker or the Postgres that is installed
npm test               # rules and permissions, about 10 seconds
npm run test:screens   # the pages in a browser, about a minute; the first time it fetches PostgREST from GitHub
```

## What they hold

| File | Holds |
|---|---|
| `tests/db/schedule.test.ts` | The next date for each kind of schedule, the day off and the holidays, the day in Riyadh, after a late inspection and after a deleted one |
| `tests/db/inspections.test.ts` | What makes an item and a unit not OK, on each limit and beside it; what is refused; who signed; wires; correcting and deleting |
| `tests/db/permissions.test.ts` | The actions in its lists, each tried by one person per permission, the owner, an administrator, a stopped one, somebody with nothing and somebody not signed in, asked of the database itself. A new table or function that is not in its lists fails it |
| `tests/db/policies.txt` | Every row policy of the database, word for word. One that is added, changed or taken out fails `permissions.test.ts` |
| `tests/db/twice.test.ts` | The same thing pressed twice, two people at the same moment, stock that never goes under zero, movements that never change |
| `tests/unit/domain.test.ts` | What the screens work out by themselves: overdue and due soon, limits, levels of risk, gate codes |
| `tests/unit/format.test.ts` | The day in Riyadh on a phone that stands elsewhere, and the first date of a unit |
| `tests/screens/` | An inspection and a store request from the page to the database, each pressed twice; the name, note and photo of an inspection; the first date of a new unit; the camera; every page on a phone and on a desk; which pages each kind of user gets |

## When something changes

- **A rule changes:** its migration, and the expected result in the test, in the same pull request, with the owner's word for the rule.
- **A new migration** is picked up by itself. Rows of real people in one (as in the three named in `tests/db/build.ts`) do not belong in the repository.
- **A new table, function or page** gets its line in the lists of `permissions.test.ts` and `pages.spec.ts`: who may.
- **A row policy changes on purpose:** `npx vitest run permissions -u` writes the new list. The reviewer reads its difference: it is who may see and write what.
- **A page looks different:** the screen tests find things by their words, taken from `src/i18n/`, and by their role, not by their looks.
- A test is not made weaker, skipped or taken out to get a change through.

## What they do not hold

- **Sign-in and managing users:** the two services in `supabase/functions/` run only in the cloud. The tests start from somebody who is signed in already.
- **The database of the factory itself.** `tests/db/sql/base.sql` and `holidays.sql` are the tables and functions from before the first migration, written down on 2026-12-24 from what stood there. Whether the factory's database is still what the files say is not looked at. `fn_update_my_name` was known to differ then.
- A real phone's camera, the label printer, printed pages, and the Excel files.
- The figures of the daily report, the store report and the monthly waste forms.
- From the page: observations, permits, risk, waste, returns, raising a store request, the catalogue, employees, holidays and users are opened, not filled in. Their rules are tried in the database. Of the form of a unit only the first date of a new one, and the page that opens after it, are held.
- **The date of a unit that is edited.** Saving the form of a weekly, two-weekly or monthly unit counts its date again from today, whatever was changed in it, and does not step over holidays. Whether that is wanted is an open question, so no test holds it.
- A login of one person can sign an inspection with another name, past the page. The page never does.
- **An inspection whose answer never came back** and is sent again is saved twice: the database has nothing to know the second by. The button holds a double press, and that is tested.
- A unit with one answer, sent with no answer at all, is saved as not OK. The page never sends that; the database does not refuse it.
- A closing of more than 14 days in a row: the next date is moved 14 days at the most, and can fall on a holiday.
