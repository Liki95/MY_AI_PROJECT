import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Activity, CompanyPrep, FileRef, Interview, InterviewNote, Job, MockSession, Project, Question, Resume, Snapshot, Task,
} from './types';

export const STORES = ['jobs', 'resumes', 'interviews', 'tasks', 'questions', 'projects', 'companies', 'notes', 'mocks', 'activities'] as const;
export type StoreName = (typeof STORES)[number];
export type SyncStoreName = 'jobs' | 'resumes' | 'interviews' | 'tasks' | 'activities';

export interface BlobRecord {
  blobId: string;
  blob: Blob;
  fileName: string;
  fileType: string;
  fileSize: number;
  storagePath: string | null;
}

export interface OutboxEntry {
  key: string; // `${store}:${docId}` — naturally coalesces rapid edits to the same doc
  store: SyncStoreName;
  docId: string;
  op: 'upsert' | 'delete';
  clientUpdatedAtMs: number;
}

interface Schema extends DBSchema {
  jobs: { key: string; value: Job };
  resumes: { key: string; value: Resume };
  interviews: { key: string; value: Interview };
  tasks: { key: string; value: Task };
  questions: { key: string; value: Question };
  projects: { key: string; value: Project };
  companies: { key: string; value: CompanyPrep };
  notes: { key: string; value: InterviewNote };
  mocks: { key: string; value: MockSession };
  activities: { key: string; value: Activity };
  blobs: { key: string; value: BlobRecord };
  syncOutbox: { key: string; value: OutboxEntry };
  meta: { key: string; value: unknown };
}

export const GUEST_DB_NAME = 'ai-career-copilot';
export const userDbName = (uid: string) => `ai-career-copilot-u-${uid}`;
const DB_VERSION = 2;

let activeDbName = GUEST_DB_NAME;
const dbCache = new Map<string, Promise<IDBPDatabase<Schema>>>();

export function getActiveDbName(): string {
  return activeDbName;
}

/** Switches the active workspace IndexedDB (null = Guest DB, uid = user-isolated DB). */
export function setActiveWorkspaceDb(uid: string | null): string {
  activeDbName = uid ? userDbName(uid) : GUEST_DB_NAME;
  return activeDbName;
}

function openNamedDb(dbName: string): Promise<IDBPDatabase<Schema>> {
  let cached = dbCache.get(dbName);
  if (!cached) {
    cached = openDB<Schema>(dbName, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          for (const s of STORES) {
            if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        }
        if (oldVersion < 2) {
          for (const s of STORES) {
            if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
          if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'blobId' });
          if (!db.objectStoreNames.contains('syncOutbox')) db.createObjectStore('syncOutbox', { keyPath: 'key' });
        }
      },
    });
    dbCache.set(dbName, cached);
  }
  return cached;
}

export function getDb() {
  return openNamedDb(activeDbName);
}

type Item<S extends StoreName> = Schema[S]['value'];

export async function loadAllFrom(dbName = activeDbName): Promise<Snapshot> {
  const db = await openNamedDb(dbName);
  const [jobs, resumes, interviews, tasks, questions, projects, companies, notes, mocks, activities] = await Promise.all(STORES.map((s) => db.getAll(s)));
  return { jobs, resumes, interviews, tasks, questions, projects, companies, notes, mocks, activities } as Snapshot;
}

export async function loadAll(): Promise<Snapshot> {
  return loadAllFrom(activeDbName);
}

export async function loadGuestSnapshot(): Promise<Snapshot> {
  return loadAllFrom(GUEST_DB_NAME);
}

export async function clearGuestStores(stores: readonly StoreName[] = ['jobs', 'resumes', 'interviews', 'tasks', 'activities']): Promise<void> {
  const db = await openNamedDb(GUEST_DB_NAME);
  const tx = db.transaction([...stores], 'readwrite');
  await Promise.all([...stores.map((s) => tx.objectStore(s).clear()), tx.done]);
}

export async function getGuestMeta<T>(key: string): Promise<T | undefined> {
  const db = await openNamedDb(GUEST_DB_NAME);
  return (await db.get('meta', key)) as T | undefined;
}

export async function setGuestMeta(key: string, value: unknown): Promise<void> {
  const db = await openNamedDb(GUEST_DB_NAME);
  await db.put('meta', value, key);
}

export async function putItem<S extends StoreName>(store: S, value: Item<S>) {
  const db = await getDb();
  await db.put(store, value as never);
}

export async function putMany<S extends StoreName>(store: S, values: Item<S>[]) {
  const db = await getDb();
  const tx = db.transaction(store, 'readwrite');
  await Promise.all([...values.map((v) => tx.store.put(v as never)), tx.done]);
}

export async function getItem<S extends StoreName>(store: S, id: string): Promise<Item<S> | undefined> {
  const db = await getDb();
  return (await db.get(store, id)) as Item<S> | undefined;
}

export async function deleteItem(store: StoreName, id: string) {
  const db = await getDb();
  await db.delete(store, id);
}

export async function clearStores(stores: readonly StoreName[] = STORES) {
  const db = await getDb();
  const tx = db.transaction([...stores], 'readwrite');
  await Promise.all([...stores.map((s) => tx.objectStore(s).clear()), tx.done]);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDb();
  return (await db.get('meta', key)) as T | undefined;
}

export async function setMeta(key: string, value: unknown) {
  const db = await getDb();
  await db.put('meta', value, key);
}

/* ---------------- Blob Store (local cache for PDF / DOCX attachments) ---------------- */

export async function computeBlobId(blob: Blob): Promise<string> {
  try {
    const buf = await blob.arrayBuffer();
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const hash = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(hash))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 32);
    }
  } catch {
    /* fallback below */
  }
  return `b-${blob.size}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function putBlob(record: BlobRecord, dbName = activeDbName): Promise<void> {
  const db = await openNamedDb(dbName);
  await db.put('blobs', record);
}

export async function getBlobRecord(blobId: string, dbName = activeDbName): Promise<BlobRecord | undefined> {
  const db = await openNamedDb(dbName);
  return db.get('blobs', blobId);
}

export async function getBlobById(blobId: string, dbName = activeDbName): Promise<Blob | null> {
  const rec = await getBlobRecord(blobId, dbName);
  return rec?.blob ?? null;
}

export async function listAllBlobs(dbName = activeDbName): Promise<BlobRecord[]> {
  const db = await openNamedDb(dbName);
  return db.getAll('blobs');
}

export async function deleteBlobById(blobId: string, dbName = activeDbName): Promise<void> {
  const db = await openNamedDb(dbName);
  await db.delete('blobs', blobId);
}

export async function buildFileRefFromBlob(blob: Blob, fileName: string, fileType: string): Promise<{ fileRef: FileRef; record: BlobRecord }> {
  const blobId = await computeBlobId(blob);
  const fileRef: FileRef = {
    blobId,
    fileName,
    fileType,
    fileSize: blob.size,
    storagePath: null,
    uploadedAt: null,
  };
  const record: BlobRecord = {
    blobId,
    blob,
    fileName,
    fileType,
    fileSize: blob.size,
    storagePath: null,
  };
  return { fileRef, record };
}

/** Removes raw Blob instances so Firestore documents contain only metadata + FileRef pointers. */
export function stripBlobsForFirestore<T>(record: T): T {
  if (!record || typeof record !== 'object') return record;
  const clone = structuredCloneWithoutBlobs(record);
  return clone as T;
}

function structuredCloneWithoutBlobs(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof Blob !== 'undefined' && val instanceof Blob) return null;
  if (Array.isArray(val)) return val.map(structuredCloneWithoutBlobs);
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (k === 'file') {
        out[k] = null;
      } else if (v !== undefined) {
        out[k] = structuredCloneWithoutBlobs(v);
      }
    }
    return out;
  }
  return val;
}

/* ---------------- Offline Sync Outbox ---------------- */

export async function putOutbox(entry: OutboxEntry, dbName = activeDbName): Promise<void> {
  const db = await openNamedDb(dbName);
  await db.put('syncOutbox', entry);
}

export async function listOutbox(dbName = activeDbName): Promise<OutboxEntry[]> {
  const db = await openNamedDb(dbName);
  const all = await db.getAll('syncOutbox');
  return all.sort((a, b) => a.clientUpdatedAtMs - b.clientUpdatedAtMs);
}

export async function removeOutboxKeys(keys: string[], dbName = activeDbName): Promise<void> {
  if (!keys.length) return;
  const db = await openNamedDb(dbName);
  const tx = db.transaction('syncOutbox', 'readwrite');
  await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
}

export async function clearOutbox(dbName = activeDbName): Promise<void> {
  const db = await openNamedDb(dbName);
  await db.clear('syncOutbox');
}
