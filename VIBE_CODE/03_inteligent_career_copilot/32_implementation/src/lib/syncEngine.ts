import { collection, doc, onSnapshot, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { uploadResumeBlob } from './cloudStorage';
import {
  deleteItem, getBlobById, getItem, listOutbox, putBlob, putItem, removeOutboxKeys, stripBlobsForFirestore,
  type OutboxEntry, type SyncStoreName, userDbName,
} from './db';
import { getFirebaseClients } from './firebase';
import { mergeJob, mergeSimple } from './merge';
import { normalizeAiPreferences } from './providers';
import type { Activity, AiPreferences, Interview, Job, Resume, Task } from './types';
import { nowIso } from './utils';

export type SyncState = 'guest' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncCallbacks {
  onStatus: (status: SyncState, pendingCount: number, lastSyncedAt?: string) => void;
  onRemoteEntity: <K extends SyncStoreName>(store: K, items: Array<Record<string, unknown> & { id: string; deletedAt?: string | null }>) => void;
  onRemoteAiPreferences: (prefs: AiPreferences) => void;
}

const SYNC_STORES: readonly SyncStoreName[] = ['jobs', 'resumes', 'interviews', 'tasks', 'activities'];

export class SyncEngine {
  private uid: string | null = null;
  private cb: SyncCallbacks | null = null;
  private unsubs: Array<() => void> = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushing = false;
  private flushRequested = false;
  private cleanupWindowListeners: (() => void) | null = null;

  start(uid: string, cb: SyncCallbacks) {
    this.stop();
    const clients = getFirebaseClients();
    if (!clients) return;
    this.uid = uid;
    this.cb = cb;

    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    void this.emitCount(online ? 'syncing' : 'offline');

    // Subscribe to each tenant-scoped Firestore collection
    for (const storeName of SYNC_STORES) {
      const colRef = collection(clients.db, 'users', uid, storeName);
      const unsub = onSnapshot(
        colRef,
        (snap) => {
          void this.handleRemoteSnapshot(uid, storeName, snap.docs.map((d) => d.data() as Record<string, unknown> & { id: string; deletedAt?: string | null }));
        },
        (err) => {
          console.error(`[sync:${storeName}]`, err);
          void this.emitCount(navigator.onLine ? 'error' : 'offline');
        },
      );
      this.unsubs.push(unsub);
    }

    // Subscribe to per-user synced AI preferences (no API keys!)
    const prefRef = doc(clients.db, 'users', uid, 'settings', 'aiPreferences');
    const unsubPref = onSnapshot(
      prefRef,
      (snap) => {
        if (snap.exists() && !snap.metadata.hasPendingWrites) {
          const prefs = normalizeAiPreferences(snap.data() as Partial<AiPreferences>);
          this.cb?.onRemoteAiPreferences(prefs);
        }
      },
      (err) => console.error('[sync:aiPreferences]', err),
    );
    this.unsubs.push(unsubPref);

    if (typeof window !== 'undefined') {
      const onOnline = () => void this.flush();
      const onOffline = () => void this.emitCount('offline');
      const onVis = () => {
        if (document.visibilityState === 'hidden') void this.flush();
      };
      window.addEventListener('online', onOnline);
      window.addEventListener('offline', onOffline);
      document.addEventListener('visibilitychange', onVis);
      this.cleanupWindowListeners = () => {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('offline', onOffline);
        document.removeEventListener('visibilitychange', onVis);
      };
    }

    // Flush any queued offline mutations immediately
    void this.flush();
  }

  stop() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    for (const u of this.unsubs) u();
    this.unsubs = [];
    this.cleanupWindowListeners?.();
    this.cleanupWindowListeners = null;
    this.uid = null;
    this.cb = null;
  }

  scheduleFlush(delayMs = 350) {
    if (!this.uid) return;
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delayMs);
  }

  async pushAiPreferences(prefs: AiPreferences): Promise<void> {
    if (!this.uid) return;
    const clients = getFirebaseClients();
    if (!clients) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    // Strip everything except safe non-secret AiPreferences fields
    const safePrefs: AiPreferences = {
      activeProvider: prefs.activeProvider,
      selectedModels: { ...prefs.selectedModels },
      temperature: prefs.temperature,
      ollamaBaseUrl: prefs.ollamaBaseUrl,
      geminiMode: prefs.geminiMode,
      updatedAt: prefs.updatedAt,
    };
    await setDoc(doc(clients.db, 'users', this.uid, 'settings', 'aiPreferences'), {
      ...safePrefs,
      serverUpdatedAt: serverTimestamp(),
    });
  }

  async flush(): Promise<void> {
    if (!this.uid) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      await this.emitCount('offline');
      return;
    }
    if (this.flushing) {
      this.flushRequested = true;
      return;
    }
    const clients = getFirebaseClients();
    if (!clients) return;

    this.flushing = true;
    const uid = this.uid;
    const dbName = userDbName(uid);

    try {
      const entries = await listOutbox(dbName);
      if (entries.length === 0) {
        await this.emitCount('synced', nowIso());
        return;
      }
      await this.emitCount('syncing');

      // Ensure any pending local resume files are uploaded to Firebase Storage first
      for (const entry of entries) {
        if (entry.op !== 'upsert') continue;
        if (entry.store === 'resumes') {
          const r = await getItem('resumes', entry.docId);
          if (r?.fileRef && !r.fileRef.storagePath) {
            const blob = r.file ?? (await getBlobById(r.fileRef.blobId, dbName));
            if (blob) {
              const uploaded = await uploadResumeBlob(uid, r.fileRef, blob);
              await putBlob({ blobId: uploaded.blobId, blob, fileName: uploaded.fileName, fileType: uploaded.fileType, fileSize: uploaded.fileSize, storagePath: uploaded.storagePath }, dbName);
              await putItem('resumes', { ...r, fileRef: uploaded });
            }
          }
        } else if (entry.store === 'jobs') {
          const j = await getItem('jobs', entry.docId);
          if (j?.resumeVersion?.fileRef && !j.resumeVersion.fileRef.storagePath) {
            const rv = j.resumeVersion;
            const blob = rv.file ?? (await getBlobById(rv.fileRef!.blobId, dbName));
            if (blob) {
              const uploaded = await uploadResumeBlob(uid, rv.fileRef!, blob);
              await putBlob({ blobId: uploaded.blobId, blob, fileName: uploaded.fileName, fileType: uploaded.fileType, fileSize: uploaded.fileSize, storagePath: uploaded.storagePath }, dbName);
              await putItem('jobs', { ...j, resumeVersion: { ...rv, fileRef: uploaded } });
            }
          }
        }
      }

      // Commit in Firestore batches (max 400 per batch)
      for (let i = 0; i < entries.length; i += 400) {
        const chunk = entries.slice(i, i + 400);
        const batch = writeBatch(clients.db);
        const committedKeys: string[] = [];

        for (const entry of chunk) {
          const ref = doc(clients.db, 'users', uid, entry.store, entry.docId);
          if (entry.op === 'delete') {
            batch.set(
              ref,
              {
                id: entry.docId,
                deletedAt: nowIso(),
                updatedAt: nowIso(),
                clientUpdatedAtMs: entry.clientUpdatedAtMs,
                serverUpdatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          } else {
            const item = await getItem(entry.store, entry.docId);
            if (!item) {
              committedKeys.push(entry.key);
              continue;
            }
            const clean = stripBlobsForFirestore(item) as unknown as Record<string, unknown>;
            batch.set(ref, { ...clean, serverUpdatedAt: serverTimestamp() }, { merge: true });
          }
          committedKeys.push(entry.key);
        }

        await batch.commit();
        await removeOutboxKeys(committedKeys, dbName);
      }

      await this.emitCount('synced', nowIso());
    } catch (e) {
      console.error('[sync:flush]', e);
      await this.emitCount(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
    } finally {
      this.flushing = false;
      if (this.flushRequested) {
        this.flushRequested = false;
        void this.flush();
      }
    }
  }

  private async handleRemoteSnapshot(
    uid: string,
    store: SyncStoreName,
    remoteDocs: Array<Record<string, unknown> & { id: string; deletedAt?: string | null }>,
  ) {
    if (this.uid !== uid) return;
    const dbName = userDbName(uid);
    const outbox = await listOutbox(dbName);
    const pendingByKey = new Map<string, OutboxEntry>(outbox.map((e) => [e.key, e]));

    const resolved: Array<Record<string, unknown> & { id: string; deletedAt?: string | null }> = [];
    for (const rDoc of remoteDocs) {
      const cleanRemote = { ...rDoc };
      delete cleanRemote.serverUpdatedAt;

      const outboxEntry = pendingByKey.get(`${store}:${rDoc.id}`);
      const localItem = await getItem(store, rDoc.id);

      let winner = cleanRemote;
      if (outboxEntry) {
        if (outboxEntry.op === 'delete') {
          // Local pending delete stays deleted until flushed
          continue;
        }
        if (localItem) {
          if (store === 'jobs') {
            winner = mergeJob(localItem as Job, cleanRemote as unknown as Job) as unknown as Record<string, unknown> & { id: string; deletedAt?: string | null };
          } else {
            winner = mergeSimple(
              localItem as Resume | Interview | Task | Activity,
              cleanRemote as unknown as Resume | Interview | Task | Activity,
            ) as unknown as Record<string, unknown> & { id: string; deletedAt?: string | null };
          }
        }
      } else if (store === 'resumes' && localItem) {
        // Preserve locally cached Blob if blobId matches
        const lr = localItem as Resume;
        const rr = cleanRemote as unknown as Resume;
        if (lr.file && lr.fileRef?.blobId && lr.fileRef.blobId === rr.fileRef?.blobId) {
          winner = { ...rr, file: lr.file } as unknown as Record<string, unknown> & { id: string; deletedAt?: string | null };
        }
      } else if (store === 'jobs' && localItem) {
        const lj = localItem as Job;
        const rj = cleanRemote as unknown as Job;
        if (lj.resumeVersion?.file && lj.resumeVersion.fileRef?.blobId && lj.resumeVersion.fileRef.blobId === rj.resumeVersion?.fileRef?.blobId) {
          winner = {
            ...rj,
            resumeVersion: { ...rj.resumeVersion, file: lj.resumeVersion.file },
          } as unknown as Record<string, unknown> & { id: string; deletedAt?: string | null };
        }
      }

      if (!winner.deletedAt) {
        await putItem(store, winner as never);
      } else {
        await deleteItem(store, winner.id);
      }
      resolved.push(winner);
    }

    this.cb?.onRemoteEntity(store, resolved);
    await this.emitCount(outbox.length > 0 ? 'syncing' : 'synced', outbox.length === 0 ? nowIso() : undefined);
  }

  private async emitCount(status: SyncState, lastSyncedAt?: string) {
    if (!this.uid) return;
    const outbox = await listOutbox(userDbName(this.uid));
    this.cb?.onStatus(status, outbox.length, lastSyncedAt);
  }
}

export const syncEngine = new SyncEngine();
