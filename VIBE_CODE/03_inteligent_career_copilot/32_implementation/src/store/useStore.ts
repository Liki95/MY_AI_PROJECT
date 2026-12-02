import { create } from 'zustand';
import { bindAiPreferencesGetter } from '@/lib/ai';
import { downloadResumeBlob } from '@/lib/cloudStorage';
import {
  buildFileRefFromBlob, clearGuestStores, clearOutbox, clearStores, deleteItem, getBlobById, getGuestMeta, getMeta,
  GUEST_DB_NAME, loadAll, loadAllFrom, loadGuestSnapshot, putBlob, putItem, putMany, putOutbox, setActiveWorkspaceDb,
  setGuestMeta, setMeta, STORES, type StoreName, type SyncStoreName, userDbName,
} from '@/lib/db';
import { buildDemoData, isDemoId } from '@/lib/demo';
import {
  isFirebaseConfigured, signInWithGooglePopupOrRedirect, signOutFirebase, subscribeAuthState, type AuthUserSummary,
} from '@/lib/firebase';
import { defaultAiPreferences, normalizeAiPreferences } from '@/lib/providers';
import { normalizeResumeVersion, suggestVersionName } from '@/lib/resumeVersion';
import { syncEngine, type SyncState } from '@/lib/syncEngine';
import {
  type Activity, type AiPreferences, type CompanyPrep, type CompanyResearch, type Confidence, type FileRef, type Interview,
  type InterviewNote, type InterviewWorkspace, type Job, type JobResumeVersion, type JobStatus, type MockSession, type Project,
  type Question, type Resume, type Task,
} from '@/lib/types';
import { blobToDataUrl, dataUrlToBlob, downloadBlob, isLinkedInUrl, nowIso, todayKey, uid } from '@/lib/utils';
import { createJobWorkspace, migrateLegacyPrepToJobs, normalizeWorkspace } from '@/lib/workspace';

export type Theme = 'dark' | 'light';
export interface Toast {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface GuestMigrationPrompt {
  uid: string;
  jobs: number;
  resumes: number;
  interviews: number;
  tasks: number;
}

type CoreKeys = SyncStoreName;
const CORE_STORES: Record<CoreKeys, StoreName> = {
  jobs: 'jobs', resumes: 'resumes', interviews: 'interviews', tasks: 'tasks', activities: 'activities',
};
const LEGACY_PREP_STORES: readonly StoreName[] = ['questions', 'projects', 'companies', 'notes', 'mocks'];
const ACTIVE_UID_KEY = 'acc-active-uid';

export type NewJob = Partial<Omit<Job, 'id' | 'statusHistory' | 'updatedAt'>> & { company: string; role: string };

interface CoreState {
  jobs: Job[];
  resumes: Resume[];
  interviews: Interview[];
  tasks: Task[];
  activities: Activity[];
}

interface State extends CoreState {
  ready: boolean;
  loadError: string | null;
  theme: Theme;
  search: string;
  toasts: Toast[];

  // Auth, multi-device sync, and per-user AI preferences
  authUser: AuthUserSummary | null;
  authReady: boolean;
  syncStatus: SyncState;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  guestMigrationPrompt: GuestMigrationPrompt | null;
  aiPreferences: AiPreferences;

  init: () => Promise<void>;
  setTheme: (t: Theme) => void;
  setSearch: (q: string) => void;
  toast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
  log: (type: Activity['type'], message: string, jobId?: string | null) => void;

  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  resolveGuestMigration: (choice: 'merge' | 'discard') => Promise<void>;
  syncNow: () => Promise<void>;
  updateAiPreferences: (patch: Partial<AiPreferences>) => Promise<void>;
  downloadResumeFile: (fileRef: FileRef | null | undefined, localBlob: Blob | null | undefined, fallbackName: string) => Promise<void>;

  addJob: (j: NewJob) => Job;
  updateJob: (id: string, patch: Partial<Job>) => void;
  moveJob: (id: string, status: JobStatus) => void;
  deleteJob: (id: string) => void;

  // Job-specific Interview Workspace operations
  ensureWorkspace: (jobId: string) => InterviewWorkspace | null;
  addWorkspaceQuestion: (jobId: string, q: Partial<Question> & { question: string; kind: Question['kind']; category: string }) => Question | null;
  updateWorkspaceQuestion: (jobId: string, kind: Question['kind'], qId: string, patch: Partial<Question>) => void;
  reviewWorkspaceQuestion: (jobId: string, kind: Question['kind'], qId: string, confidence: Confidence) => void;
  deleteWorkspaceQuestion: (jobId: string, kind: Question['kind'], qId: string) => void;
  saveWorkspaceProject: (jobId: string, p: Partial<Project> & { name: string }) => void;
  deleteWorkspaceProject: (jobId: string, projectId: string) => void;
  updateWorkspaceCompanyResearch: (jobId: string, patch: Partial<CompanyResearch>) => void;
  saveWorkspaceNote: (jobId: string, n: Partial<InterviewNote> & { round?: string }) => void;
  deleteWorkspaceNote: (jobId: string, noteId: string) => void;
  updateWorkspaceFollowUpNotes: (jobId: string, followUpNotes: string) => void;
  addWorkspaceMock: (jobId: string, m: Omit<MockSession, 'id'>) => void;

  addResume: (r: { name: string; file?: File | null; text?: string }) => Promise<Resume>;
  updateResume: (id: string, patch: Partial<Resume>) => Promise<void>;
  setDefaultResume: (id: string) => void;
  deleteResume: (id: string) => void;
  assignResume: (resumeId: string, jobIds: string[]) => void;

  // Job-specific Resume Workspace operations
  createJobResumeVersion: (
    jobId: string,
    opts?: {
      parentResumeId?: string | null;
      versionName?: string;
      notes?: string;
      emphasize?: string[];
      reduceEmphasis?: string[];
      text?: string;
      file?: File | null;
    },
  ) => Promise<JobResumeVersion | null>;
  updateJobResumeVersion: (jobId: string, patch: Partial<JobResumeVersion> & { file?: File | null }) => Promise<void>;
  deleteJobResumeVersion: (jobId: string) => void;

  addInterview: (i: Omit<Interview, 'id'>) => Interview;
  updateInterview: (id: string, patch: Partial<Interview>) => void;
  deleteInterview: (id: string) => void;

  addTask: (t: Partial<Task> & { title: string }) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  toggleTask: (id: string) => void;
  deleteTask: (id: string) => void;

  exportData: (opts: { includeFiles: boolean }) => Promise<Blob>;
  importData: (file: File, mode: 'merge' | 'replace') => Promise<{ counts: Record<string, number> }>;
  loadDemo: () => Promise<void>;
  clearDemo: () => Promise<void>;
  clearAll: () => Promise<void>;
}

const EMPTY: CoreState = { jobs: [], resumes: [], interviews: [], tasks: [], activities: [] };

const persistQuiet = (p: Promise<unknown>) =>
  p.catch((e) => {
    console.error('[persist]', e);
    useStore.getState().toast('Could not save to local storage. Your browser may be blocking IndexedDB.', 'error');
  });

function safeLocalGet(k: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null;
  } catch {
    return null;
  }
}

function safeLocalSet(k: string, v: string | null) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}

let loadedWorkspaceUid: string | null = null;
let authUnsub: (() => void) | null = null;

export const useStore = create<State>((set, get) => {
  bindAiPreferencesGetter(() => get().aiPreferences);

  const enqueueSync = (store: CoreKeys, docId: string, op: 'upsert' | 'delete', clientUpdatedAtMs: number) => {
    const activeUid = get().authUser?.uid;
    if (!activeUid) return;
    const dbName = userDbName(activeUid);
    void persistQuiet(
      putOutbox({ key: `${store}:${docId}`, store, docId, op, clientUpdatedAtMs }, dbName).then(() => {
        set((s) => ({ pendingSyncCount: Math.max(s.pendingSyncCount, 1), syncStatus: navigator.onLine ? 'syncing' : 'offline' }));
        syncEngine.scheduleFlush();
      }),
    );
  };

  const upsert = <K extends CoreKeys>(key: K, item: CoreState[K][number]) => {
    const ms = Date.now();
    const stamped = {
      ...item,
      updatedAt: (item as { updatedAt?: string }).updatedAt || nowIso(),
      clientUpdatedAtMs: ms,
      deletedAt: null,
    } as CoreState[K][number];
    set((s) => {
      const list = s[key] as Array<{ id: string }>;
      const exists = list.some((x) => x.id === (stamped as { id: string }).id);
      const next = exists ? list.map((x) => (x.id === (stamped as { id: string }).id ? stamped : x)) : [stamped, ...list];
      return { [key]: next } as unknown as Partial<State>;
    });
    void persistQuiet(putItem(CORE_STORES[key] as never, stamped as never));
    enqueueSync(key, (stamped as { id: string }).id, 'upsert', ms);
  };

  const remove = (key: CoreKeys, id: string) => {
    const ms = Date.now();
    set((s) => ({ [key]: (s[key] as Array<{ id: string }>).filter((x) => x.id !== id) }) as unknown as Partial<State>);
    void persistQuiet(deleteItem(CORE_STORES[key], id));
    enqueueSync(key, id, 'delete', ms);
  };

  /** Hydrates active IndexedDB snapshot + normalizes jobs/workspaces + runs legacy v2 migration if needed. */
  async function hydrateFromActiveDb(targetUid: string | null): Promise<void> {
    setActiveWorkspaceDb(targetUid);
    loadedWorkspaceUid = targetUid;

    const snap = await loadAll();
    let jobs = snap.jobs
      .filter((j) => !j.deletedAt)
      .map((j) => {
        const ws = normalizeWorkspace(j.interviewWorkspace);
        const rv = normalizeResumeVersion(j.resumeVersion);
        return { ...j, ...(ws ? { interviewWorkspace: ws } : {}), ...(rv ? { resumeVersion: rv } : {}) };
      });

    // One-time non-destructive migration of any legacy global prep stores into job-specific workspaces
    const alreadyMigrated = await getMeta<boolean>('jobWorkspacesMigratedV3');
    if (!alreadyMigrated) {
      const { jobs: migrated, changed } = migrateLegacyPrepToJobs(jobs, snap.interviews, {
        questions: snap.questions,
        projects: snap.projects,
        companies: snap.companies,
        notes: snap.notes,
        mocks: snap.mocks,
      });
      jobs = migrated;
      if (changed) await putMany('jobs', jobs);
      await clearStores(LEGACY_PREP_STORES);
      await setMeta('jobWorkspacesMigratedV3', true);
    }

    const resumes = snap.resumes.filter((r) => !r.deletedAt);
    const interviews = snap.interviews.filter((i) => !i.deletedAt);
    const tasks = snap.tasks.filter((t) => !t.deletedAt);
    const activities = snap.activities.filter((a) => !a.deletedAt).sort((a, b) => b.at.localeCompare(a.at));

    const savedAiPrefs = await getMeta<Partial<AiPreferences>>('aiPreferences');
    const aiPreferences = normalizeAiPreferences(savedAiPrefs);

    set({
      jobs,
      resumes,
      interviews,
      tasks,
      activities,
      aiPreferences,
      ready: true,
      loadError: null,
    });
  }

  /** Attaches live Firestore listeners + checks if local guest items exist to merge/discard. */
  async function attachCloudSyncForUser(user: AuthUserSummary) {
    if (loadedWorkspaceUid !== user.uid) {
      await hydrateFromActiveDb(user.uid);
    }
    set({ authUser: user, authReady: true });
    safeLocalSet(ACTIVE_UID_KEY, user.uid);

    // Check if Guest DB has non-demo items not yet claimed by this uid
    const alreadyClaimed = await getGuestMeta<boolean>(`claimedBy:${user.uid}`);
    if (!alreadyClaimed) {
      const guest = await loadGuestSnapshot();
      const nonDemo = <T extends { id: string; deletedAt?: string | null }>(list: T[]) => list.filter((x) => !isDemoId(x.id) && !x.deletedAt);
      const counts = {
        jobs: nonDemo(guest.jobs).length,
        resumes: nonDemo(guest.resumes).length,
        interviews: nonDemo(guest.interviews).length,
        tasks: nonDemo(guest.tasks).length,
      };
      if (counts.jobs + counts.resumes + counts.interviews + counts.tasks > 0) {
        set({ guestMigrationPrompt: { uid: user.uid, ...counts } });
      }
    }

    syncEngine.start(user.uid, {
      onStatus(status, pendingCount, lastSyncedAt) {
        set((s) => ({
          syncStatus: status,
          pendingSyncCount: pendingCount,
          lastSyncedAt: lastSyncedAt ?? s.lastSyncedAt,
        }));
      },
      onRemoteEntity(store, remoteItems) {
        set((s) => {
          const existing = s[store] as Array<{ id: string }>;
          const byId = new Map(existing.map((x) => [x.id, x]));
          for (const item of remoteItems) {
            if (item.deletedAt) byId.delete(item.id);
            else byId.set(item.id, item as unknown as { id: string });
          }
          const next = Array.from(byId.values());
          if (store === 'activities') {
            (next as Activity[]).sort((a, b) => b.at.localeCompare(a.at));
          }
          return { [store]: next } as unknown as Partial<State>;
        });
      },
      onRemoteAiPreferences(prefs) {
        const cur = get().aiPreferences;
        if (prefs.updatedAt >= cur.updatedAt) {
          set({ aiPreferences: prefs });
          void persistQuiet(setMeta('aiPreferences', prefs));
        }
      },
    });
  }

  /** Mutate a job's Interview Workspace atomically and persist the Job record. */
  const mutateWorkspace = (jobId: string, fn: (ws: InterviewWorkspace, job: Job) => InterviewWorkspace) => {
    const job = get().jobs.find((j) => j.id === jobId);
    if (!job) return null;
    const base = job.interviewWorkspace ?? createJobWorkspace(job);
    const nextWs: InterviewWorkspace = { ...fn(base, job), updatedAt: nowIso() };
    const nextJob: Job = { ...job, interviewWorkspace: nextWs, updatedAt: nowIso() };
    upsert('jobs', nextJob);
    return nextWs;
  };

  return {
    ...EMPTY,
    ready: false,
    loadError: null,
    theme: 'dark',
    search: '',
    toasts: [],
    authUser: null,
    authReady: false,
    syncStatus: 'guest',
    pendingSyncCount: 0,
    lastSyncedAt: null,
    guestMigrationPrompt: null,
    aiPreferences: defaultAiPreferences(),

    async init() {
      try {
        const theme: Theme = safeLocalGet('acc-theme') === 'light' ? 'light' : 'dark';
        const lastUid = isFirebaseConfigured() ? safeLocalGet(ACTIVE_UID_KEY) : null;
        await hydrateFromActiveDb(lastUid);
        set({ theme });
        if (typeof document !== 'undefined') {
          document.documentElement.classList.toggle('dark', theme === 'dark');
        }

        if (!authUnsub) {
          authUnsub = subscribeAuthState((user) => {
            if (user) {
              void attachCloudSyncForUser(user);
            } else {
              syncEngine.stop();
              safeLocalSet(ACTIVE_UID_KEY, null);
              if (loadedWorkspaceUid !== null) {
                void hydrateFromActiveDb(null).then(() => {
                  set({ authUser: null, authReady: true, syncStatus: 'guest', pendingSyncCount: 0, guestMigrationPrompt: null });
                });
              } else {
                set({ authUser: null, authReady: true, syncStatus: 'guest', pendingSyncCount: 0 });
              }
            }
          });
        }
      } catch (e) {
        console.error(e);
        set({ ready: true, authReady: true, loadError: 'Local storage (IndexedDB) is unavailable in this browser context. Data cannot be saved.' });
      }
    },

    setTheme(theme) {
      set({ theme });
      if (typeof document !== 'undefined') document.documentElement.classList.toggle('dark', theme === 'dark');
      safeLocalSet('acc-theme', theme);
    },
    setSearch: (search) => set({ search }),
    toast(message, tone = 'success') {
      const id = uid();
      set((s) => ({ toasts: [...s.toasts, { id, message, tone }].slice(-4) }));
      setTimeout(() => get().dismissToast(id), 3800);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    log(type, message, jobId = null) {
      const a: Activity = { id: uid(), type, message, at: nowIso(), jobId };
      set((s) => ({ activities: [a, ...s.activities].slice(0, 300) }));
      void persistQuiet(putItem('activities', a));
    },

    /* ---------------- auth & cloud sync ---------------- */
    async signInWithGoogle() {
      const user = await signInWithGooglePopupOrRedirect();
      if (user) {
        await attachCloudSyncForUser(user);
        get().toast(`Signed in as ${user.displayName || user.email || 'Google User'}`);
      }
    },

    async signOut() {
      syncEngine.stop();
      await signOutFirebase();
      safeLocalSet(ACTIVE_UID_KEY, null);
      await hydrateFromActiveDb(null);
      set({ authUser: null, syncStatus: 'guest', pendingSyncCount: 0, lastSyncedAt: null, guestMigrationPrompt: null });
      get().toast('Signed out — switched to local Guest Mode', 'info');
    },

    async resolveGuestMigration(choice) {
      const prompt = get().guestMigrationPrompt;
      if (!prompt) return;
      const targetUid = prompt.uid;
      const targetDb = userDbName(targetUid);
      setActiveWorkspaceDb(targetUid);

      if (choice === 'merge') {
        const guest = await loadGuestSnapshot();
        const guestFull = await loadAllFrom(GUEST_DB_NAME);
        const keep = <T extends { id: string; deletedAt?: string | null }>(xs: T[]) => xs.filter((x) => !isDemoId(x.id) && !x.deletedAt);
        const nowMs = Date.now();

        const gJobs = keep(guest.jobs);
        const gResumes = keep(guest.resumes);
        const gInterviews = keep(guest.interviews);
        const gTasks = keep(guest.tasks);

        // Migrate any guest Blobs into user DB blobs store & attach FileRefs
        for (const r of gResumes) {
          let blob = r.file;
          if (!blob && r.fileRef?.blobId) blob = await getBlobById(r.fileRef.blobId, GUEST_DB_NAME);
          if (blob && !r.fileRef) {
            const built = await buildFileRefFromBlob(blob, r.fileName || `${r.name}.pdf`, r.fileType || blob.type || 'application/octet-stream');
            r.fileRef = built.fileRef;
            await putBlob(built.record, targetDb);
          } else if (blob && r.fileRef) {
            await putBlob({ blobId: r.fileRef.blobId, blob, fileName: r.fileRef.fileName, fileType: r.fileRef.fileType, fileSize: r.fileRef.fileSize, storagePath: r.fileRef.storagePath }, targetDb);
          }
          r.updatedAt = r.updatedAt ?? nowIso();
          r.clientUpdatedAtMs = r.clientUpdatedAtMs ?? nowMs;
        }
        for (const j of gJobs) {
          if (j.resumeVersion) {
            const rv = j.resumeVersion;
            let blob = rv.file;
            if (!blob && rv.fileRef?.blobId) blob = await getBlobById(rv.fileRef.blobId, GUEST_DB_NAME);
            if (blob && !rv.fileRef) {
              const built = await buildFileRefFromBlob(blob, rv.fileName || `${rv.versionName}.pdf`, rv.fileType || blob.type || 'application/octet-stream');
              rv.fileRef = built.fileRef;
              await putBlob(built.record, targetDb);
            } else if (blob && rv.fileRef) {
              await putBlob({ blobId: rv.fileRef.blobId, blob, fileName: rv.fileRef.fileName, fileType: rv.fileRef.fileType, fileSize: rv.fileRef.fileSize, storagePath: rv.fileRef.storagePath }, targetDb);
            }
          }
          j.clientUpdatedAtMs = j.clientUpdatedAtMs ?? nowMs;
        }

        const mergeInto = <T extends { id: string }>(cur: T[], incoming: T[]) => {
          const map = new Map(cur.map((x) => [x.id, x]));
          for (const x of incoming) if (!map.has(x.id)) map.set(x.id, x);
          return Array.from(map.values());
        };

        const mergedJobs = mergeInto(get().jobs, gJobs);
        const mergedResumes = mergeInto(get().resumes, gResumes);
        const mergedInterviews = mergeInto(get().interviews, gInterviews);
        const mergedTasks = mergeInto(get().tasks, gTasks);

        await Promise.all([
          putMany('jobs', mergedJobs),
          putMany('resumes', mergedResumes),
          putMany('interviews', mergedInterviews),
          putMany('tasks', mergedTasks),
        ]);

        for (const j of gJobs) await putOutbox({ key: `jobs:${j.id}`, store: 'jobs', docId: j.id, op: 'upsert', clientUpdatedAtMs: nowMs }, targetDb);
        for (const r of gResumes) await putOutbox({ key: `resumes:${r.id}`, store: 'resumes', docId: r.id, op: 'upsert', clientUpdatedAtMs: nowMs }, targetDb);
        for (const i of gInterviews) await putOutbox({ key: `interviews:${i.id}`, store: 'interviews', docId: i.id, op: 'upsert', clientUpdatedAtMs: nowMs }, targetDb);
        for (const t of gTasks) await putOutbox({ key: `tasks:${t.id}`, store: 'tasks', docId: t.id, op: 'upsert', clientUpdatedAtMs: nowMs }, targetDb);

        set({ jobs: mergedJobs, resumes: mergedResumes, interviews: mergedInterviews, tasks: mergedTasks });
        void clearGuestStores(['jobs', 'resumes', 'interviews', 'tasks', 'activities']);
        void guestFull;
        void syncEngine.flush();
        get().toast(`Merged ${gJobs.length} jobs and ${gResumes.length} resumes into your Google workspace`);
      } else {
        await clearGuestStores(['jobs', 'resumes', 'interviews', 'tasks', 'activities']);
        get().toast('Guest local data discarded', 'info');
      }

      await setGuestMeta(`claimedBy:${targetUid}`, true);
      set({ guestMigrationPrompt: null });
    },

    async syncNow() {
      await syncEngine.flush();
      await syncEngine.pushAiPreferences(get().aiPreferences);
    },

    async updateAiPreferences(patch) {
      const cur = get().aiPreferences;
      const next = normalizeAiPreferences({
        ...cur,
        ...patch,
        selectedModels: { ...cur.selectedModels, ...(patch.selectedModels ?? {}) },
        updatedAt: nowIso(),
      });
      set({ aiPreferences: next });
      await setMeta('aiPreferences', next);
      if (get().authUser) {
        try {
          await syncEngine.pushAiPreferences(next);
        } catch (e) {
          console.error('[aiPrefs:sync]', e);
        }
      }
    },

    async downloadResumeFile(fileRef, localBlob, fallbackName) {
      let blob: Blob | null = localBlob ?? null;
      if (!blob && fileRef?.blobId) {
        blob = await getBlobById(fileRef.blobId);
      }
      if (!blob && fileRef?.storagePath) {
        get().toast('Downloading resume from cloud storage…', 'info');
        blob = await downloadResumeBlob(fileRef.storagePath);
        await putBlob({
          blobId: fileRef.blobId,
          blob,
          fileName: fileRef.fileName,
          fileType: fileRef.fileType,
          fileSize: fileRef.fileSize,
          storagePath: fileRef.storagePath,
        });
      }
      if (!blob) {
        get().toast('No file attached for this resume.', 'error');
        return;
      }
      downloadBlob(blob, fileRef?.fileName || fallbackName);
    },

    /* ---------------- jobs ---------------- */
    addJob(input) {
      const status = input.status ?? 'Wishlist';
      const at = nowIso();
      const url = input.url ?? '';
      const id = uid();
      const base: Job = {
        company: input.company.trim(), role: input.role.trim(), url, source: input.source ?? (isLinkedInUrl(url) ? 'LinkedIn' : 'Other'),
        location: input.location ?? '', workType: input.workType ?? 'Remote', salary: input.salary ?? '',
        resumeId: input.resumeId ?? get().resumes.find((r) => r.isDefault && !r.archived)?.id ?? null,
        dateSaved: input.dateSaved ?? at, dateApplied: input.dateApplied ?? (status === 'Wishlist' ? null : at),
        notes: input.notes ?? '', jobDescription: input.jobDescription ?? '', status,
        id, statusHistory: [{ status, at }], updatedAt: at,
        interviewWorkspace: input.interviewWorkspace,
      };
      if (status === 'Interview' && !base.interviewWorkspace) {
        base.interviewWorkspace = createJobWorkspace(base);
      }
      upsert('jobs', base);
      get().log('job', `Saved ${base.role} at ${base.company}`, base.id);
      return base;
    },

    updateJob(id, patch) {
      const job = get().jobs.find((j) => j.id === id);
      if (!job) return;
      const next: Job = { ...job, ...patch, updatedAt: nowIso() };
      if (patch.url !== undefined) next.source = isLinkedInUrl(patch.url) ? 'LinkedIn' : 'Other';
      if (patch.status && patch.status !== job.status) {
        next.statusHistory = [...job.statusHistory, { status: patch.status, at: nowIso() }];
        if (patch.status !== 'Wishlist' && !next.dateApplied) next.dateApplied = nowIso();
        if (patch.status === 'Interview' && !next.interviewWorkspace) {
          next.interviewWorkspace = createJobWorkspace(next);
        }
      }
      upsert('jobs', next);
    },

    moveJob(id, status) {
      const job = get().jobs.find((j) => j.id === id);
      if (!job || job.status === status) return;
      const hadWs = Boolean(job.interviewWorkspace);
      get().updateJob(id, { status });
      get().log('status', `${job.company} moved to ${status}`, id);
      if (status === 'Interview' && !hadWs) {
        get().log('prep', `Created Interview Workspace for ${job.company}`, id);
        get().toast(`Interview Workspace ready for ${job.company}`, 'info');
      }
    },

    deleteJob(id) {
      const job = get().jobs.find((j) => j.id === id);
      remove('jobs', id);
      for (const t of get().tasks.filter((x) => x.jobId === id)) upsert('tasks', { ...t, jobId: null });
      for (const i of get().interviews.filter((x) => x.jobId === id)) upsert('interviews', { ...i, jobId: null });
      if (job) get().log('job', `Deleted ${job.role} at ${job.company}`);
    },

    /* ---------------- job-specific interview workspace ---------------- */
    ensureWorkspace(jobId) {
      const job = get().jobs.find((j) => j.id === jobId);
      if (!job) return null;
      if (job.interviewWorkspace) return job.interviewWorkspace;
      const ws = createJobWorkspace(job);
      upsert('jobs', { ...job, interviewWorkspace: ws, updatedAt: nowIso() });
      get().log('prep', `Created Interview Workspace for ${job.company}`, jobId);
      return ws;
    },

    addWorkspaceQuestion(jobId, input) {
      const q: Question = {
        id: `${jobId}-q-${uid().slice(0, 8)}`,
        kind: input.kind,
        category: input.category,
        question: input.question.trim(),
        answer: input.answer ?? '',
        tags: input.tags ?? [],
        difficulty: input.difficulty ?? 'Medium',
        lastReviewed: null,
        confidence: input.confidence ?? 'Low',
        notes: input.notes ?? '',
        builtin: false,
      };
      const res = mutateWorkspace(jobId, (ws) =>
        input.kind === 'behavioral'
          ? { ...ws, behavioralQuestions: [q, ...ws.behavioralQuestions] }
          : { ...ws, technicalQuestions: [q, ...ws.technicalQuestions] },
      );
      return res ? q : null;
    },

    updateWorkspaceQuestion(jobId, kind, qId, patch) {
      mutateWorkspace(jobId, (ws) => {
        const key = kind === 'behavioral' ? 'behavioralQuestions' : 'technicalQuestions';
        const existing = ws[key].find((q) => q.id === qId);
        if (!existing) return ws;
        const updated: Question = { ...existing, ...patch };
        if (patch.kind && patch.kind !== kind) {
          const otherKey = patch.kind === 'behavioral' ? 'behavioralQuestions' : 'technicalQuestions';
          return { ...ws, [key]: ws[key].filter((q) => q.id !== qId), [otherKey]: [updated, ...ws[otherKey]] };
        }
        return { ...ws, [key]: ws[key].map((q) => (q.id === qId ? updated : q)) };
      });
    },

    reviewWorkspaceQuestion(jobId, kind, qId, confidence) {
      get().updateWorkspaceQuestion(jobId, kind, qId, { confidence, lastReviewed: nowIso() });
    },

    deleteWorkspaceQuestion(jobId, kind, qId) {
      mutateWorkspace(jobId, (ws) => {
        const key = kind === 'behavioral' ? 'behavioralQuestions' : 'technicalQuestions';
        return { ...ws, [key]: ws[key].filter((q) => q.id !== qId) };
      });
    },

    saveWorkspaceProject(jobId, p) {
      const full: Project = {
        id: p.id ?? uid(),
        name: p.name.trim(),
        domain: p.domain ?? '',
        responsibilities: p.responsibilities ?? '',
        challenges: p.challenges ?? '',
        achievements: p.achievements ?? '',
        technologies: p.technologies ?? '',
        questionsAsked: p.questionsAsked ?? '',
        lessonsLearned: p.lessonsLearned ?? '',
      };
      mutateWorkspace(jobId, (ws) => ({
        ...ws,
        projects: ws.projects.some((x) => x.id === full.id) ? ws.projects.map((x) => (x.id === full.id ? full : x)) : [full, ...ws.projects],
      }));
    },

    deleteWorkspaceProject(jobId, projectId) {
      mutateWorkspace(jobId, (ws) => ({ ...ws, projects: ws.projects.filter((x) => x.id !== projectId) }));
    },

    updateWorkspaceCompanyResearch(jobId, patch) {
      mutateWorkspace(jobId, (ws) => ({ ...ws, companyResearch: { ...ws.companyResearch, ...patch } }));
    },

    saveWorkspaceNote(jobId, n) {
      mutateWorkspace(jobId, (ws, job) => {
        const full: InterviewNote = {
          id: n.id ?? uid(),
          company: n.company?.trim() || job.company,
          role: n.role?.trim() || job.role,
          round: n.round ?? '',
          questionsAsked: n.questionsAsked ?? '',
          answersGiven: n.answersGiven ?? '',
          feedback: n.feedback ?? '',
          lessons: n.lessons ?? '',
          createdAt: n.createdAt ?? nowIso(),
        };
        return {
          ...ws,
          interviewNotes: ws.interviewNotes.some((x) => x.id === full.id)
            ? ws.interviewNotes.map((x) => (x.id === full.id ? full : x))
            : [full, ...ws.interviewNotes],
        };
      });
    },

    deleteWorkspaceNote(jobId, noteId) {
      mutateWorkspace(jobId, (ws) => ({ ...ws, interviewNotes: ws.interviewNotes.filter((x) => x.id !== noteId) }));
    },

    updateWorkspaceFollowUpNotes(jobId, followUpNotes) {
      mutateWorkspace(jobId, (ws) => ({ ...ws, followUpNotes }));
    },

    addWorkspaceMock(jobId, m) {
      const session: MockSession = { ...m, id: uid() };
      const job = get().jobs.find((j) => j.id === jobId);
      mutateWorkspace(jobId, (ws) => ({ ...ws, mockSessions: [session, ...ws.mockSessions] }));
      if (job) get().log('prep', `Completed ${m.category} mock interview for ${job.company} (${m.highConfidence}/${m.total} High)`, jobId);
    },

    /* ---------------- resumes ---------------- */
    async addResume({ name, file, text }) {
      let body = text ?? '';
      if (file && !body && (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name))) body = (await file.text()).slice(0, 50_000);
      const first = get().resumes.filter((r) => !r.archived).length === 0;
      let fileRef: FileRef | null = null;
      if (file) {
        const built = await buildFileRefFromBlob(file, file.name, file.type || 'application/octet-stream');
        fileRef = built.fileRef;
        await putBlob(built.record);
      }
      const now = nowIso();
      const resume: Resume = {
        id: uid(), name: name.trim() || file?.name?.replace(/\.[^.]+$/, '') || 'Untitled Resume', fileName: file?.name ?? null, fileType: file?.type ?? null, fileSize: file?.size ?? null,
        file: file ?? null, fileRef, text: body, archived: false, isDefault: first, createdAt: now, updatedAt: now,
      };
      upsert('resumes', resume);
      get().log('resume', `Added resume "${resume.name}"`);
      return resume;
    },

    async updateResume(id, patch) {
      const r = get().resumes.find((x) => x.id === id);
      if (!r) return;
      const next: Resume = { ...r, ...patch, updatedAt: nowIso() };
      if (patch.file) {
        const resolvedName = patch.fileName || (patch.file instanceof File ? patch.file.name : r.fileName) || `${r.name}.pdf`;
        const built = await buildFileRefFromBlob(patch.file, resolvedName, patch.fileType || patch.file.type || 'application/octet-stream');
        next.fileRef = built.fileRef;
        await putBlob(built.record);
      } else if (patch.file === null) {
        next.fileRef = null;
      }
      upsert('resumes', next);
    },

    setDefaultResume(id) {
      for (const r of get().resumes) if (r.isDefault !== (r.id === id)) upsert('resumes', { ...r, isDefault: r.id === id, archived: r.id === id ? false : r.archived, updatedAt: nowIso() });
    },

    deleteResume(id) {
      remove('resumes', id);
      for (const j of get().jobs) {
        const matchDirect = j.resumeId === id;
        const matchParent = j.resumeVersion?.parentResumeId === id;
        if (matchDirect || matchParent) {
          upsert('jobs', {
            ...j,
            resumeId: matchDirect ? null : j.resumeId,
            resumeVersion: matchParent && j.resumeVersion ? { ...j.resumeVersion, parentResumeId: null } : j.resumeVersion,
            updatedAt: nowIso(),
          });
        }
      }
    },

    assignResume(resumeId, jobIds) {
      const set_ = new Set(jobIds);
      for (const j of get().jobs) {
        if (set_.has(j.id) && j.resumeId !== resumeId) upsert('jobs', { ...j, resumeId, updatedAt: nowIso() });
        else if (!set_.has(j.id) && j.resumeId === resumeId) upsert('jobs', { ...j, resumeId: null, updatedAt: nowIso() });
      }
    },

    /* ---------------- job-specific resume workspace ---------------- */
    async createJobResumeVersion(jobId, opts = {}) {
      const job = get().jobs.find((j) => j.id === jobId);
      if (!job) return null;
      const parentId = opts.parentResumeId !== undefined ? opts.parentResumeId : job.resumeId;
      const parent = parentId ? get().resumes.find((r) => r.id === parentId) : undefined;
      const file = opts.file ?? null;
      let text = opts.text ?? '';
      if (file && !text && (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name))) {
        text = (await file.text()).slice(0, 50_000);
      }
      if (!text && parent?.text) text = parent.text;
      let fileRef: FileRef | null = null;
      if (file) {
        const built = await buildFileRefFromBlob(file, file.name, file.type || 'application/octet-stream');
        fileRef = built.fileRef;
        await putBlob(built.record);
      }
      const now = nowIso();
      const version: JobResumeVersion = {
        id: `${job.id}-rv-${uid().slice(0, 8)}`,
        versionName: opts.versionName?.trim() || suggestVersionName(job.company, job.role),
        parentResumeId: parent?.id ?? null,
        parentResumeName: parent?.name ?? 'Standalone',
        fileName: file?.name ?? null,
        fileType: file?.type ?? null,
        fileSize: file?.size ?? null,
        file,
        fileRef,
        text,
        emphasize: opts.emphasize ?? [],
        reduceEmphasis: opts.reduceEmphasis ?? [],
        notes: opts.notes ?? '',
        createdAt: now,
        updatedAt: now,
      };
      upsert('jobs', { ...job, resumeId: parent?.id ?? job.resumeId, resumeVersion: version, updatedAt: now });
      get().log('resume', `Created resume version "${version.versionName}" for ${job.company}`, job.id);
      return version;
    },

    async updateJobResumeVersion(jobId, patch) {
      const job = get().jobs.find((j) => j.id === jobId);
      if (!job || !job.resumeVersion) return;
      const cur = job.resumeVersion;
      const { file, ...rest } = patch;
      let nextFile = cur.file;
      let nextFileRef = cur.fileRef ?? null;
      let nextFileName = rest.fileName !== undefined ? rest.fileName : cur.fileName;
      let nextFileType = rest.fileType !== undefined ? rest.fileType : cur.fileType;
      let nextFileSize = rest.fileSize !== undefined ? rest.fileSize : cur.fileSize;
      let nextText = rest.text !== undefined ? rest.text : cur.text;
      if (file) {
        nextFile = file;
        nextFileName = file.name;
        nextFileType = file.type;
        nextFileSize = file.size;
        const built = await buildFileRefFromBlob(file, file.name, file.type || 'application/octet-stream');
        nextFileRef = built.fileRef;
        await putBlob(built.record);
        if (!nextText.trim() && (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name))) {
          nextText = (await file.text()).slice(0, 50_000);
        }
      } else if (file === null) {
        nextFile = null;
        nextFileRef = null;
        nextFileName = null;
        nextFileType = null;
        nextFileSize = null;
      }
      const nextParentId = rest.parentResumeId !== undefined ? rest.parentResumeId : cur.parentResumeId;
      const parentObj = nextParentId ? get().resumes.find((r) => r.id === nextParentId) : undefined;
      const nextVersion: JobResumeVersion = {
        ...cur,
        ...rest,
        parentResumeId: nextParentId,
        parentResumeName: rest.parentResumeName ?? parentObj?.name ?? cur.parentResumeName,
        file: nextFile,
        fileRef: nextFileRef,
        fileName: nextFileName,
        fileType: nextFileType,
        fileSize: nextFileSize,
        text: nextText,
        updatedAt: nowIso(),
      };
      upsert('jobs', { ...job, resumeId: nextParentId ?? job.resumeId, resumeVersion: nextVersion, updatedAt: nowIso() });
    },

    deleteJobResumeVersion(jobId) {
      const job = get().jobs.find((j) => j.id === jobId);
      if (!job || !job.resumeVersion) return;
      const removedName = job.resumeVersion.versionName;
      const { resumeVersion: _removed, ...rest } = job;
      void _removed;
      upsert('jobs', { ...rest, updatedAt: nowIso() });
      get().log('resume', `Removed custom resume version "${removedName}" from ${job.company}`, job.id);
    },

    /* ---------------- interviews ---------------- */
    addInterview(input) {
      const iv: Interview = { ...input, id: uid(), updatedAt: nowIso() };
      upsert('interviews', iv);
      get().log('interview', `Scheduled ${iv.round} with ${iv.company}`, iv.jobId);
      const job = iv.jobId ? get().jobs.find((j) => j.id === iv.jobId) : undefined;
      if (job && iv.status !== 'Cancelled') {
        if (['Wishlist', 'Applied', 'Follow-Up'].includes(job.status)) {
          get().moveJob(job.id, 'Interview');
        } else if (!job.interviewWorkspace) {
          get().ensureWorkspace(job.id);
        }
      }
      return iv;
    },
    updateInterview(id, patch) {
      const iv = get().interviews.find((x) => x.id === id);
      if (iv) upsert('interviews', { ...iv, ...patch, updatedAt: nowIso() });
    },
    deleteInterview: (id) => remove('interviews', id),

    /* ---------------- tasks ---------------- */
    addTask(input) {
      const t: Task = {
        id: uid(), title: input.title.trim(), description: input.description ?? '', type: input.type ?? 'Follow-Up', priority: input.priority ?? 'Medium',
        dueDate: input.dueDate ?? todayKey(), status: 'Open', jobId: input.jobId ?? null, completedAt: null, updatedAt: nowIso(),
      };
      upsert('tasks', t);
      get().log('task', `Added task "${t.title}"`, t.jobId);
      return t;
    },
    updateTask(id, patch) {
      const t = get().tasks.find((x) => x.id === id);
      if (t) upsert('tasks', { ...t, ...patch, updatedAt: nowIso() });
    },
    toggleTask(id) {
      const t = get().tasks.find((x) => x.id === id);
      if (!t) return;
      const done = t.status === 'Open';
      upsert('tasks', { ...t, status: done ? 'Done' : 'Open', completedAt: done ? nowIso() : null, updatedAt: nowIso() });
      if (done) get().log('task', `Completed "${t.title}"`, t.jobId);
    },
    deleteTask: (id) => remove('tasks', id),

    /* ---------------- data management (NEVER exports API keys!) ---------------- */
    async exportData({ includeFiles }) {
      const s = get();
      const resumes = await Promise.all(
        s.resumes.map(async (r) => {
          const { file, ...rest } = r;
          const resolved = file ?? (rest.fileRef?.blobId ? await getBlobById(rest.fileRef.blobId) : null);
          const fileData = includeFiles && resolved && resolved.size <= 5 * 1024 * 1024 ? await blobToDataUrl(resolved) : null;
          return { ...rest, fileData };
        }),
      );
      const jobs = await Promise.all(
        s.jobs.map(async (j) => {
          if (!j.resumeVersion) return j;
          const { file, ...restRv } = j.resumeVersion;
          const resolved = file ?? (restRv.fileRef?.blobId ? await getBlobById(restRv.fileRef.blobId) : null);
          const fileData = includeFiles && resolved && resolved.size <= 5 * 1024 * 1024 ? await blobToDataUrl(resolved) : null;
          return { ...j, resumeVersion: { ...restRv, fileData } };
        }),
      );
      const payload = {
        app: 'ai-career-copilot',
        version: 4,
        exportedAt: nowIso(),
        includesFiles: includeFiles,
        data: { jobs, resumes, interviews: s.interviews, tasks: s.tasks, activities: s.activities, aiPreferences: s.aiPreferences },
      };
      return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    },

    async importData(file, mode) {
      if (file.size > 60 * 1024 * 1024) throw new Error('File is too large to import.');
      let parsed: { app?: string; data?: Record<string, unknown> };
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        throw new Error('That file is not valid JSON.');
      }
      if (parsed.app !== 'ai-career-copilot' || !parsed.data || typeof parsed.data !== 'object') {
        throw new Error('This is not an AI Career Copilot export or backup file.');
      }
      const d = parsed.data;
      const arr = <T,>(k: string): T[] => (Array.isArray(d[k]) ? (d[k] as T[]).filter((x) => x && typeof (x as { id?: unknown }).id === 'string') : []);

      const resumeRows = arr<Resume & { fileData?: string | null }>('resumes');
      const resumes: Resume[] = [];
      for (const r of resumeRows) {
        const { fileData, ...rest } = r;
        let blob: Blob | null = null;
        if (fileData && typeof fileData === 'string' && fileData.startsWith('data:')) {
          try {
            blob = await dataUrlToBlob(fileData);
          } catch { /* skip broken file */ }
        }
        let fileRef = rest.fileRef ?? null;
        if (blob) {
          const built = await buildFileRefFromBlob(blob, rest.fileName || `${rest.name}.pdf`, rest.fileType || blob.type || 'application/octet-stream');
          fileRef = built.fileRef;
          await putBlob(built.record);
        }
        resumes.push({ ...rest, file: blob, fileRef, text: rest.text ?? '', archived: !!rest.archived, isDefault: !!rest.isDefault, updatedAt: rest.updatedAt ?? nowIso() });
      }

      const rawJobRows = arr<Job & { resumeVersion?: JobResumeVersion & { fileData?: string | null } }>('jobs');
      const rawJobs: Job[] = [];
      for (const j of rawJobRows) {
        let rv: JobResumeVersion | undefined;
        if (j.resumeVersion) {
          const { fileData, ...restRv } = j.resumeVersion;
          let blob: Blob | null = null;
          if (fileData && typeof fileData === 'string' && fileData.startsWith('data:')) {
            try {
              blob = await dataUrlToBlob(fileData);
            } catch { /* skip broken file */ }
          }
          rv = normalizeResumeVersion({ ...restRv, file: blob });
          if (rv && blob) {
            const built = await buildFileRefFromBlob(blob, rv.fileName || `${rv.versionName}.pdf`, rv.fileType || blob.type || 'application/octet-stream');
            rv.fileRef = built.fileRef;
            await putBlob(built.record);
          }
        }
        rawJobs.push({
          ...j,
          statusHistory: Array.isArray(j.statusHistory) ? j.statusHistory : [],
          jobDescription: j.jobDescription ?? '',
          resumeVersion: rv,
          interviewWorkspace: normalizeWorkspace(j.interviewWorkspace),
        });
      }
      const interviews = arr<Interview>('interviews');

      const { jobs } = migrateLegacyPrepToJobs(rawJobs, interviews, {
        questions: arr<Question>('questions'),
        projects: arr<Project>('projects'),
        companies: arr<CompanyPrep>('companies'),
        notes: arr<InterviewNote>('notes'),
        mocks: arr<MockSession>('mocks'),
      });

      const incoming: CoreState = {
        jobs,
        resumes,
        interviews,
        tasks: arr<Task>('tasks'),
        activities: arr<Activity>('activities'),
      };

      if (mode === 'replace') await clearStores(STORES);
      for (const key of Object.keys(CORE_STORES) as CoreKeys[]) await putMany(CORE_STORES[key] as never, incoming[key] as never);
      await setMeta('jobWorkspacesMigratedV3', true);

      if (d.aiPreferences && typeof d.aiPreferences === 'object') {
        const nextPrefs = normalizeAiPreferences(d.aiPreferences as Partial<AiPreferences>);
        await setMeta('aiPreferences', nextPrefs);
        set({ aiPreferences: nextPrefs });
      }

      if (get().authUser) {
        const ms = Date.now();
        for (const key of ['jobs', 'resumes', 'interviews', 'tasks'] as const) {
          for (const item of incoming[key]) {
            await putOutbox({ key: `${key}:${item.id}`, store: key, docId: item.id, op: 'upsert', clientUpdatedAtMs: ms });
          }
        }
        void syncEngine.flush();
      }

      const fresh = await loadAll();
      fresh.activities.sort((a, b) => b.at.localeCompare(a.at));
      set({
        jobs: fresh.jobs.filter((x) => !x.deletedAt),
        resumes: fresh.resumes.filter((x) => !x.deletedAt),
        interviews: fresh.interviews.filter((x) => !x.deletedAt),
        tasks: fresh.tasks.filter((x) => !x.deletedAt),
        activities: fresh.activities.filter((x) => !x.deletedAt),
      });
      get().log('data', mode === 'replace' ? 'Restored data from backup' : 'Imported data from JSON');
      return { counts: Object.fromEntries((Object.keys(incoming) as CoreKeys[]).map((k) => [k, incoming[k].length])) };
    },

    async loadDemo() {
      const demo = buildDemoData();
      for (const key of Object.keys(demo) as CoreKeys[]) {
        await putMany(CORE_STORES[key] as never, demo[key] as never);
        if (get().authUser && key !== 'activities') {
          const ms = Date.now();
          for (const item of demo[key]) {
            await putOutbox({ key: `${key}:${item.id}`, store: key, docId: item.id, op: 'upsert', clientUpdatedAtMs: ms });
          }
        }
      }
      const fresh = await loadAll();
      fresh.activities.sort((a, b) => b.at.localeCompare(a.at));
      set({ jobs: fresh.jobs, resumes: fresh.resumes, interviews: fresh.interviews, tasks: fresh.tasks, activities: fresh.activities });
      if (get().authUser) void syncEngine.flush();
    },

    async clearDemo() {
      const fresh = await loadAll();
      const ms = Date.now();
      for (const key of Object.keys(CORE_STORES) as CoreKeys[]) {
        for (const item of fresh[key] as Array<{ id: string }>) {
          if (isDemoId(item.id)) {
            await deleteItem(CORE_STORES[key], item.id);
            if (get().authUser) await putOutbox({ key: `${key}:${item.id}`, store: key, docId: item.id, op: 'delete', clientUpdatedAtMs: ms });
          }
        }
      }
      const after = await loadAll();
      after.activities.sort((a, b) => b.at.localeCompare(a.at));
      set({ jobs: after.jobs, resumes: after.resumes, interviews: after.interviews, tasks: after.tasks, activities: after.activities });
      if (get().authUser) void syncEngine.flush();
    },

    async clearAll() {
      const prev = get();
      if (prev.authUser) {
        const ms = Date.now();
        for (const key of ['jobs', 'resumes', 'interviews', 'tasks', 'activities'] as const) {
          for (const item of prev[key]) {
            await putOutbox({ key: `${key}:${item.id}`, store: key, docId: item.id, op: 'delete', clientUpdatedAtMs: ms });
          }
        }
        void syncEngine.flush();
      } else {
        await clearOutbox();
      }
      await clearStores(STORES);
      await setMeta('jobWorkspacesMigratedV3', true);
      set({ ...EMPTY });
    },
  };
});
