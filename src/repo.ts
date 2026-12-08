import type { Table } from 'dexie';
import { newBase, now, uid, type EntityBase } from './core';
import { db, type ChangeLogEntry, type Setting } from './db';

type BaseKeys = keyof EntityBase;

export async function createEntity<T extends EntityBase>(
  table: Table<T, string>,
  input: Omit<T, BaseKeys>,
  entityType: string,
): Promise<T> {
  const row = { ...input, ...newBase() } as T;
  await db.transaction('rw', table, db.changeLog, async () => {
    await table.add(row);
    const log: ChangeLogEntry = {
      id: uid(),
      entityType,
      entityId: row.id,
      op: 'create',
      rev: row.rev,
      at: row.createdAt,
      deviceId: row.deviceId,
      fieldMask: Object.keys(input),
    };
    await db.changeLog.add(log);
  });
  return row;
}

export async function updateEntity<T extends EntityBase>(
  table: Table<T, string>,
  id: string,
  patch: Partial<Omit<T, BaseKeys>>,
  entityType: string,
): Promise<T | undefined> {
  return db.transaction('rw', table, db.changeLog, async () => {
    const current = await table.get(id);
    if (!current) return undefined;
    const updated = { ...current, ...patch, rev: current.rev + 1, updatedAt: now(), deviceId: current.deviceId };
    await table.put(updated);
    await db.changeLog.add({
      id: uid(),
      entityType,
      entityId: id,
      op: 'update',
      rev: updated.rev,
      at: updated.updatedAt,
      deviceId: updated.deviceId,
      fieldMask: Object.keys(patch),
    });
    return updated;
  });
}

export async function softDelete<T extends EntityBase>(table: Table<T, string>, id: string, entityType: string): Promise<void> {
  await setDeleted(table, id, now(), entityType);
}

export async function restoreEntity<T extends EntityBase>(table: Table<T, string>, id: string, entityType: string): Promise<void> {
  await setDeleted(table, id, null, entityType);
}

export async function hardDelete<T extends EntityBase>(table: Table<T, string>, id: string): Promise<void> {
  await table.delete(id);
}

async function setDeleted<T extends EntityBase>(
  table: Table<T, string>,
  id: string,
  deletedAt: number | null,
  entityType: string,
): Promise<void> {
  await db.transaction('rw', table, db.changeLog, async () => {
    const current = await table.get(id);
    if (!current) return;
    const updated = { ...current, deletedAt, rev: current.rev + 1, updatedAt: now() };
    await table.put(updated);
    await db.changeLog.add({
      id: uid(),
      entityType,
      entityId: id,
      op: deletedAt ? 'delete' : 'restore',
      rev: updated.rev,
      at: updated.updatedAt,
      deviceId: updated.deviceId,
      fieldMask: ['deletedAt'],
    });
  });
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key);
  return (row?.value as T | undefined) ?? fallback;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const row: Setting = { key, value };
  await db.settings.put(row);
}

export async function recordUsage(type: string, dimension: string | null = null): Promise<void> {
  await db.usageEvents.add({
    id: uid(),
    type,
    at: now(),
    dimension,
    sessionId: sessionKey(),
    durationMs: null,
  });
}

let session: string | null = null;
function sessionKey(): string {
  if (!session) session = uid();
  return session;
}
