import 'fake-indexeddb/auto'
import { openDB } from 'idb'
import { expect, test } from 'vitest'
import { createProgress } from '../src/game/rules'
import { loadSave, SaveConflict, writeSave } from '../src/persistence/save'

test('commits a single current version, rejects a competing stale write, and recovers its backup', async () => {
  const initial = createProgress('夹页', 'test-run')
  const before = await loadSave()
  expect(before.snapshot).toBeNull()
  const first = await writeSave(initial, null)
  expect(first.revision).toBe(1)

  const concurrent = await Promise.allSettled([
    writeSave({ ...initial, name: '先到的回执' }, first.revision),
    writeSave({ ...initial, name: '过期的回执' }, first.revision),
  ])
  expect(concurrent.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
  const rejected = concurrent.find((result) => result.status === 'rejected')
  expect(rejected?.reason).toBeInstanceOf(SaveConflict)

  const loaded = await loadSave()
  expect(loaded.snapshot?.revision).toBe(2)
  const db = await openDB('pil-time-archive', 1)
  await db.put('snapshots', { ...loaded.snapshot, progress: null }, 'current')
  db.close()

  const recovered = await loadSave()
  expect(recovered.recovered).toBe(true)
  expect(recovered.snapshot?.progress.name).toBe(initial.name)
  expect(recovered.revision).toBe(2)
  expect((await writeSave(initial, recovered.revision)).revision).toBe(3)
})
