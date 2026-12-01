import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { z } from 'zod'
import { progressSchema, type Progress } from '../game/rules'
import { campaignSchema, migrateChapterSave, type Campaign } from '../game/campaign'

const legacySnapshot = z.object({
  schemaVersion: z.literal(1),
  contentVersion: z.literal('italy-1'),
  revision: z.number().int().positive(),
  savedAt: z.string(),
  progress: progressSchema,
})

const snapshotSchema = legacySnapshot.extend({
  schemaVersion: z.literal(2),
  contentVersion: z.literal('archive-1'),
  progress: campaignSchema,
})
type Snapshot = z.infer<typeof snapshotSchema>

interface ArchiveDb extends DBSchema {
  snapshots: { key: 'current' | 'backup'; value: unknown }
}

let connection: Promise<IDBPDatabase<ArchiveDb>> | undefined

function openArchive() {
  connection ??= openDB<ArchiveDb>('pil-time-archive', 1, {
    upgrade(db) { db.createObjectStore('snapshots') },
    blocking(_currentVersion, _nextVersion, event) {
      if (event.target instanceof IDBDatabase) event.target.close()
      connection = undefined
    },
    terminated() { connection = undefined },
  }).catch((error: unknown) => {
    connection = undefined
    throw error
  })
  return connection
}

const versionSchema = z.object({ revision: z.number().int().positive() })
const formatSchema = z.union([
  legacySnapshot.pick({ schemaVersion: true, contentVersion: true }),
  snapshotSchema.pick({ schemaVersion: true, contentVersion: true }),
])

function readSnapshot(raw: unknown): Snapshot | null {
  const current = snapshotSchema.safeParse(raw)
  if (current.success) return current.data
  const legacy = legacySnapshot.safeParse(raw)
  return legacy.success ? {
    ...legacy.data, schemaVersion: 2, contentVersion: 'archive-1', progress: migrateChapterSave(legacy.data.progress),
  } : null
}

function revisionOf(raw: unknown) {
  const value = versionSchema.safeParse(raw)
  return value.success ? value.data.revision : null
}

export class SaveConflict extends Error {}
export class IncompatibleSave extends Error {}

export async function loadSave() {
  const database = await openArchive()
  const transaction = database.transaction('snapshots')
  const [raw, backup] = await Promise.all([
    transaction.store.get('current'),
    transaction.store.get('backup'),
  ])
  await transaction.done
  if (raw !== undefined && typeof raw === 'object' && raw !== null && 'schemaVersion' in raw &&
      !formatSchema.safeParse(raw).success) {
    throw new IncompatibleSave('此调查档需要对应版本的游戏才能打开。')
  }
  const current = readSnapshot(raw)
  if (current) return { snapshot: current, revision: current.revision, recovered: false }
  const previous = readSnapshot(backup)
  if (previous) return { snapshot: previous, revision: revisionOf(raw), recovered: true }
  if (raw !== undefined || backup !== undefined) throw new IncompatibleSave('当前档与备份均无法读取。')
  return { snapshot: null, revision: null, recovered: false }
}

export async function writeSave(progress: Campaign | Progress, expectedRevision: number | null) {
  const database = await openArchive()
  const transaction = database.transaction('snapshots', 'readwrite')
  const raw = await transaction.store.get('current')
  const seenRevision = revisionOf(raw)
  if (seenRevision !== expectedRevision) {
    await transaction.done
    throw new SaveConflict('另一个标签页已经保存了更新的档案。')
  }
  if (raw !== undefined && typeof raw === 'object' && raw !== null && 'schemaVersion' in raw &&
      !formatSchema.safeParse(raw).success) {
    await transaction.done
    throw new IncompatibleSave('现有档案需要对应版本的游戏才能打开。')
  }
  const current = readSnapshot(raw)
  const snapshot: Snapshot = {
    schemaVersion: 2,
    contentVersion: 'archive-1',
    revision: (seenRevision ?? 0) + 1,
    savedAt: new Date().toISOString(),
    progress: 'stage' in progress ? migrateChapterSave(progress) : progress,
  }
  if (current) await transaction.store.put(raw, 'backup')
  await transaction.store.put(snapshot, 'current')
  await transaction.done
  return snapshot
}
