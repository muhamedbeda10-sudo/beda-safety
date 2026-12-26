import type { Permission, Role } from '../../src/lib/domain.ts'

/** Made-up people, one for each way of using the app. Nobody here is real. */
interface Person {
  id: string
  name: string
  email: string
  role: Role
  active: boolean
  permissions: Permission[]
}

let made = 0
function person(name: string, permissions: Permission[], more: Partial<Person> = {}): Person {
  made += 1
  return {
    id: `00000000-0000-4000-8000-${String(made).padStart(12, '0')}`,
    name: `Test ${name}`,
    email: `test${made}@example.com`,
    role: 'user',
    active: true,
    permissions,
    ...more,
  }
}

/** The names on the shared login. */
export const SHARED_NAMES = ['Shared One', 'Shared Two']

export const PEOPLE = {
  owner: person('Owner', [], { role: 'owner' }),
  admin: person('Admin', [], { role: 'admin' }),
  otherAdmin: person('Other admin', [], { role: 'admin' }),
  inspector: person('Inspector', ['inspections.view', 'inspections.submit']),
  /** Walks the round and looks after the units themselves. */
  equipmentKeeper: person('Equipment keeper', [
    'inspections.view',
    'inspections.submit',
    'equipment.manage',
  ]),
  corrector: person('Corrector', ['inspections.view', 'inspections.edit']),
  storekeeper: person('Storekeeper', [
    'store.view',
    'store.request',
    'store.approve',
    'store.returns',
    'store.stock',
  ]),
  storeViewer: person('Store viewer', ['store.view']),
  /** Reads the reports and nothing else. */
  reader: person('Reader', ['reports.view']),
  observer: person('Observer', ['observations.view', 'observations.edit', 'permits.view', 'permits.edit']),
  nobody: person('Nobody', []),
  /** Several people on one account. */
  shared: person('Shared login', ['inspections.view', 'inspections.submit']),
  stopped: person('Stopped', ['inspections.view', 'inspections.submit'], { active: false }),
  stoppedAdmin: person('Stopped admin', [], { role: 'admin', active: false }),
} satisfies Record<string, Person>

export type Who = keyof typeof PEOPLE
