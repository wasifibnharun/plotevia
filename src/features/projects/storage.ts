import { openDB, type IDBPDatabase } from 'idb';
import {
  parseProjectJson,
  serializeProject,
  type PlotLabProject,
} from '../../domain/project';

const DB_NAME = 'plotlab';
const DB_VERSION = 1;
const STORE_NAME = 'workspace';
const KEY_CURRENT = 'current';
const KEY_PREVIOUS = 'previous';

export interface StoredWorkspaceRecord {
  rawJson: string;
  savedAt: string;
}

export type LoadWorkspaceResult =
  | { kind: 'empty' }
  | { kind: 'ok'; project: PlotLabProject; savedAt: string }
  | { kind: 'corrupt'; rawText: string; savedAt: string | null; message: string }
  | { kind: 'unavailable'; message: string };

export type WriteWorkspaceResult =
  | { ok: true; savedAt: string }
  | { ok: false; reason: string };

let dbPromise: Promise<IDBPDatabase> | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function enqueueWrite<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function getDb(): Promise<IDBPDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this browser context.'));
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

function formatStorageError(err: unknown): string {
  if (err && typeof err === 'object') {
    const name = (err as { name?: string }).name;
    const msg = (err as { message?: string }).message;
    if (name === 'QuotaExceededError') {
      return 'Browser storage quota exceeded.';
    }
    if (msg) return msg;
  }
  return 'IndexedDB storage is unavailable or blocked.';
}

async function readRecord(key: string): Promise<{ ok: true; record: StoredWorkspaceRecord | null } | { ok: false; message: string }> {
  try {
    const db = await getDb();
    const raw = await db.get(STORE_NAME, key);
    if (raw === undefined || raw === null) {
      return { ok: true, record: null };
    }
    if (typeof raw === 'string') {
      return { ok: true, record: { rawJson: raw, savedAt: '' } };
    }
    if (typeof raw === 'object' && typeof (raw as StoredWorkspaceRecord).rawJson === 'string') {
      return { ok: true, record: raw as StoredWorkspaceRecord };
    }
    return {
      ok: true,
      record: { rawJson: JSON.stringify(raw), savedAt: '' },
    };
  } catch (err) {
    return { ok: false, message: formatStorageError(err) };
  }
}

export async function loadWorkspaceKey(key: 'current' | 'previous'): Promise<LoadWorkspaceResult> {
  const res = await readRecord(key);
  if (!res.ok) {
    return { kind: 'unavailable', message: res.message };
  }
  if (!res.record) {
    return { kind: 'empty' };
  }
  const parsed = parseProjectJson(res.record.rawJson);
  if (!parsed.ok) {
    return {
      kind: 'corrupt',
      rawText: res.record.rawJson,
      savedAt: res.record.savedAt || null,
      message: parsed.message,
    };
  }
  return {
    kind: 'ok',
    project: parsed.project,
    savedAt: res.record.savedAt || parsed.project.updatedAt,
  };
}

export async function saveWorkspaceKey(
  key: 'current' | 'previous',
  project: PlotLabProject,
): Promise<WriteWorkspaceResult> {
  return enqueueWrite(async () => {
    try {
      const rawJson = serializeProject(project);
      const savedAt = new Date().toISOString();
      const db = await getDb();
      await db.put(STORE_NAME, { rawJson, savedAt } satisfies StoredWorkspaceRecord, key);
      return { ok: true, savedAt };
    } catch (err) {
      return { ok: false, reason: formatStorageError(err) };
    }
  });
}

export async function hasPreviousWorkspace(): Promise<boolean> {
  const res = await readRecord(KEY_PREVIOUS);
  return res.ok && res.record !== null;
}

export async function clearStoredWorkspaces(): Promise<WriteWorkspaceResult> {
  return enqueueWrite(async () => {
    try {
      const db = await getDb();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      await Promise.all([
        tx.store.delete(KEY_CURRENT),
        tx.store.delete(KEY_PREVIOUS),
        tx.done,
      ]);
      return { ok: true, savedAt: new Date().toISOString() };
    } catch (err) {
      return { ok: false, reason: formatStorageError(err) };
    }
  });
}

export async function deleteCurrentWorkspaceOnly(): Promise<WriteWorkspaceResult> {
  return enqueueWrite(async () => {
    try {
      const db = await getDb();
      await db.delete(STORE_NAME, KEY_CURRENT);
      return { ok: true, savedAt: new Date().toISOString() };
    } catch (err) {
      return { ok: false, reason: formatStorageError(err) };
    }
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // Non-fatal
  }
  return false;
}
