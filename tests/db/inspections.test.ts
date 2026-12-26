import { describe, expect, it } from 'vitest'
import { PEOPLE, SHARED_NAMES, type Who } from './people.ts'
import { unit, type Scene, type UnitItem } from './scene.ts'
import { useDatabase } from './use-database.ts'

const { scene } = useDatabase()

/** An answer to an item: a word for a check, `value` for a reading. */
type Answer = { result?: string; value?: string; note?: string }

function submit(
  s: Scene,
  u: { id: string; items: string[] },
  answers: Answer[] | null,
  more: Record<string, unknown> = {},
  who: Who = 'inspector',
) {
  return s.call(who, 'fn_submit_equipment_inspection', {
    p_equipment_id: u.id,
    ...(answers && {
      p_answers: answers.map((a, i) => ({ equipment_checklist_item_id: u.items[i], ...a })),
    }),
    ...more,
  })
}
const saved = (s: Scene, u: { id: string }) =>
  s.one('select count(*) from inspections where equipment_id = $1', [u.id])
const result = (s: Scene, id: unknown) => s.one('select overall_result from inspections where id = $1', [id])

/** One item of this kind, answered: what the inspection came to, or what refused it. */
async function judged(s: Scene, item: UnitItem, answer: Answer) {
  await s.at('2026-12-26 10:00+03')
  const u = await unit(s, {}, [item])
  let id: unknown
  const refused = await s.refusal(submit(s, u, [answer]).then((v) => (id = v)))
  if (refused) {
    expect(await saved(s, u)).toBe(0)
    expect(await s.one('select next_due_date from equipment where id = $1', [u.id])).toBe('2026-12-01')
    return refused
  }
  return result(s, id)
}

describe('a unit with one answer', () => {
  it.each([
    ['ok', 'pass'],
    ['not_ok', 'fail'],
  ])('%s is kept as %s', (answer, expected) =>
    scene(async (s) => {
      const u = await unit(s)
      expect(await result(s, await submit(s, u, null, { p_result: answer }))).toBe(expected)
      expect(await saved(s, u)).toBe(1)
    })(),
  )

  it(
    'any other word is refused',
    scene(async (s) => {
      const u = await unit(s)
      expect(await s.refusal(submit(s, u, null, { p_result: 'pass' }))).toBe('INVALID_RESULT')
      expect(await saved(s, u)).toBe(0)
    }),
  )
})

describe('what makes an item, and with it the unit, not OK', () => {
  it.each<[string, UnitItem, Answer, string]>([
    ['a check OK', {}, { result: 'ok' }, 'pass'],
    ['a check not OK', {}, { result: 'not_ok' }, 'fail'],
    ['a check that does not apply', {}, { result: 'na' }, 'pass'],
    ['a check with no answer', {}, {}, 'INVALID_RESULT'],
    ['a check with an unknown answer', {}, { result: 'maybe' }, 'INVALID_RESULT'],

    // limits 10 to 15: the limits themselves are allowed
    ['a number just under the least', { kind: 'number', min: 10, max: 15 }, { value: '9.99' }, 'fail'],
    ['a number on the least', { kind: 'number', min: 10, max: 15 }, { value: '10' }, 'pass'],
    ['a number on the most', { kind: 'number', min: 10, max: 15 }, { value: '15' }, 'pass'],
    ['a number just over the most', { kind: 'number', min: 10, max: 15 }, { value: '15.01' }, 'fail'],
    ['a number under zero, only a least of 0', { kind: 'number', min: 0 }, { value: '-1' }, 'fail'],
    ['a large number, only a least', { kind: 'number', min: 0 }, { value: '99999' }, 'pass'],
    ['a number under a most alone', { kind: 'number', max: 15 }, { value: '-20' }, 'pass'],
    ['a number with no limits', { kind: 'number' }, { value: '-20' }, 'pass'],
    ['a number over the most, sent as OK', { kind: 'number', max: 15 }, { value: '16', result: 'ok' }, 'fail'],
    ['a word for a number', { kind: 'number' }, { value: 'high' }, 'INVALID_READING'],
    ['two points in a number', { kind: 'number' }, { value: '1.2.3' }, 'INVALID_READING'],
    ['no number', { kind: 'number' }, { value: '  ' }, 'INCOMPLETE'],

    // today is 26 December 2026: a thing is good to the end of its day
    ['a date that was yesterday', { kind: 'date' }, { value: '2026-12-25' }, 'fail'],
    ['a date that is today', { kind: 'date' }, { value: '2026-12-26' }, 'pass'],
    ['a date to come', { kind: 'date' }, { value: '2027-06-01' }, 'pass'],
    ['a date gone by, sent as OK', { kind: 'date' }, { value: '2026-12-25', result: 'ok' }, 'fail'],
    ['a dated thing that is missing', { kind: 'date' }, { result: 'not_ok' }, 'fail'],
    ['no date, and not said to be missing', { kind: 'date' }, { result: 'na' }, 'INCOMPLETE'],
    ['a day that does not exist', { kind: 'date' }, { value: '2027-02-30' }, 'INVALID_READING'],

    ['a written note', { kind: 'text' }, { value: 'two are missing' }, 'pass'],
    ['a written note sent as not OK', { kind: 'text' }, { value: 'two are missing', result: 'not_ok' }, 'pass'],
    ['an empty note', { kind: 'text' }, {}, 'pass'],
  ])('%s', (_name, item, answer, expected) =>
    scene(async (s) => {
      expect(await judged(s, item, answer)).toBe(expected)
    })(),
  )
})

describe('a unit with several items', () => {
  const three: UnitItem[] = [{}, { kind: 'number', min: 10, max: 15 }, { kind: 'date' }]
  const good: Answer[] = [{ result: 'ok' }, { value: '12' }, { value: '2099-01-01' }]

  it(
    'one item not OK fails the unit, wherever it stands',
    scene(async (s) => {
      const u = await unit(s, {}, three)
      expect(await result(s, await submit(s, u, good))).toBe('pass')
      expect(await result(s, await submit(s, u, [{ result: 'not_ok' }, good[1], good[2]]))).toBe('fail')
      expect(await result(s, await submit(s, u, [good[0], { value: '20' }, good[2]]))).toBe('fail')
      expect(await result(s, await submit(s, u, [good[0], good[1], { result: 'not_ok' }]))).toBe('fail')
    }),
  )

  it(
    'keeps every answer with the words the item had, and a comma as a point',
    scene(async (s) => {
      const u = await unit(s, {}, three)
      const id = await submit(s, u, [{ result: 'na', note: ' seen ' }, { value: '12,5' }, { value: '2099-01-01' }])
      await s.sql("update equipment_checklist_items set item_text = 'Reworded' where equipment_id = $1", [u.id])
      expect(
        await s.sql(
          `select item_text_snapshot as text, result, value, note from inspection_answers
           where inspection_id = $1 order by item_text_snapshot`,
          [id],
        ),
      ).toEqual([
        { text: 'Item 1', result: 'na', value: null, note: 'seen' },
        { text: 'Item 2', result: 'ok', value: '12.5', note: null },
        { text: 'Item 3', result: 'ok', value: '2099-01-01', note: null },
      ])
    }),
  )

  it(
    'is refused when an item was left out, sent twice or belongs to another unit',
    scene(async (s) => {
      const u = await unit(s, {}, three)
      const other = await unit(s, {}, [{}])
      const twice = { id: u.id, items: [u.items[0], u.items[1], u.items[1]] }
      const foreign = { id: u.id, items: [u.items[0], u.items[1], other.items[0]] }
      expect(await s.refusal(submit(s, u, good.slice(0, 2)))).toBe('INCOMPLETE')
      expect(await s.refusal(submit(s, twice, [good[0], good[1], good[1]]))).toBe('INVALID_ITEM')
      expect(await s.refusal(submit(s, foreign, [good[0], good[1], { result: 'ok' }]))).toBe('INVALID_ITEM')
      expect(await s.refusal(submit(s, u, []))).toBe('NO_ANSWERS')
      expect(await s.refusal(submit(s, u, null, { p_result: 'ok' }))).toBe('NO_ANSWERS')
      expect(await saved(s, u)).toBe(0)
    }),
  )

  it(
    'a note may be left out, and so may an item that was stopped',
    scene(async (s) => {
      const u = await unit(s, {}, [{}, { kind: 'text' }, { active: false }])
      expect(await result(s, await submit(s, u, [{ result: 'ok' }]))).toBe('pass')
    }),
  )
})

describe('which unit, and who signed', () => {
  it(
    'a stopped unit is refused, and so is one that does not exist',
    scene(async (s) => {
      const u = await unit(s, { is_active: false })
      expect(await s.refusal(submit(s, u, null, { p_result: 'ok' }))).toBe('EQUIPMENT_NOT_FOUND')
      const none = { id: '00000000-0000-4000-9000-000000000000', items: [] }
      expect(await s.refusal(submit(s, none, null, { p_result: 'ok' }))).toBe('EQUIPMENT_NOT_FOUND')
      expect(await saved(s, u)).toBe(0)
    }),
  )

  it(
    'the account and the name of the person are kept',
    scene(async (s) => {
      const u = await unit(s)
      await submit(s, u, null, { p_result: 'ok', p_note: '  fine  ' })
      expect(
        await s.one('select inspector_id, inspector_name, note from inspections where equipment_id = $1', [u.id]),
      ).toEqual({ inspector_id: PEOPLE.inspector.id, inspector_name: PEOPLE.inspector.name, note: 'fine' })
    }),
  )

  it(
    'what expired yesterday in Riyadh has expired, also just after midnight there',
    scene(async (s) => {
      await s.at('2026-12-26 00:30+03')
      const u = await unit(s, {}, [{ kind: 'date' }])
      await submit(s, u, [{ value: '2026-12-25' }])
      expect(await s.one('select overall_result from inspections where equipment_id = $1', [u.id])).toBe('fail')
    }),
  )

  it(
    'the photos are kept, of the unit and of an item',
    scene(async (s) => {
      const u = await unit(s, {}, [{}])
      const answer = { equipment_checklist_item_id: u.items[0], result: 'ok', photo_url: 'item.jpg' }
      const id = await s.call('inspector', 'fn_submit_equipment_inspection', {
        p_equipment_id: u.id,
        p_answers: [answer],
        p_photo_url: 'unit.jpg',
      })
      expect(await s.one('select photo_url from inspections where id = $1', [id])).toBe('unit.jpg')
      expect(await s.one('select photo_url from inspection_answers where inspection_id = $1', [id])).toBe('item.jpg')
    }),
  )

  it(
    'a shared login has to name one of its own people who is still on it',
    scene(async (s) => {
      const u = await unit(s)
      const as = (name?: string) =>
        submit(s, u, null, { p_result: 'ok', ...(name && { p_inspector_name: name }) }, 'shared')
      expect(await s.refusal(as())).toBe('INSPECTOR_REQUIRED')
      expect(await s.refusal(as('Somebody Else'))).toBe('INSPECTOR_REQUIRED')
      await s.sql("insert into profile_members (profile_id, name) values ($1, 'On Another')", [PEOPLE.inspector.id])
      expect(await s.refusal(as('On Another'))).toBe('INSPECTOR_REQUIRED')
      await s.sql('update profile_members set is_active = false where name = $1', [SHARED_NAMES[1]])
      expect(await s.refusal(as(SHARED_NAMES[1]))).toBe('INSPECTOR_REQUIRED')
      await as(SHARED_NAMES[0])
      expect(await s.one('select inspector_name from inspections where equipment_id = $1', [u.id])).toBe(
        SHARED_NAMES[0],
      )
    }),
  )
})

describe('a lifting wire', () => {
  const out = (s: Scene, u: { id: string }) =>
    s.one('select out_of_service_at is not null as out, out_of_service_reason as reason from equipment where id = $1', [u.id])
  const wire = (s: Scene) => unit(s, { category: 'wire' })
  const check = (s: Scene, u: { id: string; items: string[] }, r: string, who: Who, note?: string) =>
    submit(s, u, null, { p_result: r, ...(note && { p_note: note }) }, who)

  it(
    'is not rejected without a reason',
    scene(async (s) => {
      const w = await wire(s)
      expect(await s.refusal(check(s, w, 'not_ok', 'inspector'))).toBe('REASON_REQUIRED')
      expect(await s.refusal(check(s, w, 'not_ok', 'inspector', '   '))).toBe('REASON_REQUIRED')
      expect(await saved(s, w)).toBe(0)
      // any other unit may fail without one
      expect(await s.refusal(check(s, await unit(s), 'not_ok', 'inspector'))).toBeNull()
    }),
  )

  it(
    'leaves service when it is rejected, and comes back only with a pass by who manages equipment',
    scene(async (s) => {
      const w = await wire(s)
      await s.at('2026-12-26 10:00+03')
      await check(s, w, 'not_ok', 'inspector', 'broken strand')
      expect(await out(s, w)).toEqual({ out: true, reason: 'broken strand' })

      await s.at('2026-12-26 11:00+03')
      await check(s, w, 'ok', 'inspector')
      expect(await out(s, w)).toMatchObject({ out: true })

      await s.at('2026-12-26 12:00+03')
      await check(s, w, 'ok', 'equipmentKeeper')
      expect(await out(s, w)).toEqual({ out: false, reason: null })
    }),
  )

  it(
    'is not brought back by hand, nor by calling it something else',
    scene(async (s) => {
      const w = await wire(s)
      await check(s, w, 'not_ok', 'inspector', 'broken strand')
      for (const change of ['out_of_service_at = null', "category = 'other'"]) {
        const attempt = s.as('owner', `update equipment set ${change} where id = $1`, [w.id])
        expect(await s.refusal(attempt)).toBe('OUT_OF_SERVICE')
      }
    }),
  )

  it(
    'goes out again when the check that brought it back is deleted',
    scene(async (s) => {
      const w = await wire(s)
      await s.at('2026-12-26 10:00+03')
      await check(s, w, 'not_ok', 'inspector', 'broken strand')
      await s.at('2026-12-26 11:00+03')
      const back = await check(s, w, 'ok', 'equipmentKeeper')
      await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: back })
      expect(await out(s, w)).toEqual({ out: true, reason: 'broken strand' })
    }),
  )
})

describe('a wire whose check is corrected', () => {
  it(
    'needs a reason to become a rejection, and then leaves service',
    scene(async (s) => {
      const w = await unit(s, { category: 'wire' })
      const id = await submit(s, w, null, { p_result: 'ok' })
      const correct = (note: string) =>
        s.call('corrector', 'fn_update_inspection', { p_inspection_id: id, p_note: note, p_result: 'not_ok' })
      expect(await s.refusal(correct(' '))).toBe('REASON_REQUIRED')
      await correct('broken strand')
      expect(await s.one('select out_of_service_reason from equipment where id = $1', [w.id])).toBe('broken strand')
    }),
  )
})

describe('correcting the log', () => {
  it(
    'the answer of a unit with one answer may be corrected',
    scene(async (s) => {
      const u = await unit(s)
      const id = await submit(s, u, null, { p_result: 'ok' })
      await s.call('corrector', 'fn_update_inspection', { p_inspection_id: id, p_note: ' x ', p_result: 'not_ok' })
      expect(await s.one('select overall_result, note from inspections where id = $1', [id])).toEqual({
        overall_result: 'fail',
        note: 'x',
      })
      expect(
        await s.refusal(s.call('corrector', 'fn_update_inspection', { p_inspection_id: id, p_result: 'pass' })),
      ).toBe('INVALID_RESULT')
    }),
  )

  it(
    'a result worked out from items stays what the items say',
    scene(async (s) => {
      const u = await unit(s, {}, [{}])
      const id = await submit(s, u, [{ result: 'not_ok' }])
      await s.call('corrector', 'fn_update_inspection', { p_inspection_id: id, p_note: 'seen', p_result: 'ok' })
      expect(await s.one('select overall_result, note from inspections where id = $1', [id])).toEqual({
        overall_result: 'fail',
        note: 'seen',
      })
    }),
  )

  it(
    'a deleted inspection leaves who deleted it, and when, in the audit log',
    scene(async (s) => {
      const u = await unit(s, {}, [{}])
      const id = await submit(s, u, [{ result: 'ok' }])
      await s.at('2026-12-26 10:00+03')
      await s.call('corrector', 'fn_delete_inspection', { p_inspection_id: id })
      expect(await saved(s, u)).toBe(0)
      expect(await s.one('select count(*) from inspection_answers where inspection_id = $1', [id])).toBe(0)
      expect(
        await s.one(
          `select user_id, details ->> 'deleted_by_name' as name, details ->> 'equipment_id' as unit,
                  at = '2026-12-26 10:00+03' as then
           from audit_log where entity = 'inspections' and action = 'delete' and entity_id = $1`,
          [id],
        ),
      ).toEqual({ user_id: PEOPLE.corrector.id, name: PEOPLE.corrector.name, unit: u.id, then: true })
    }),
  )

  it(
    'a unit is stopped and never deleted: its inspections stay',
    scene(async (s) => {
      const u = await unit(s)
      await submit(s, u, null, { p_result: 'ok' })
      await s.call('equipmentKeeper', 'fn_delete_equipment', { p_equipment_id: u.id })
      expect(await s.one('select is_active from equipment where id = $1', [u.id])).toBe(false)
      expect(await saved(s, u)).toBe(1)
    }),
  )
})
