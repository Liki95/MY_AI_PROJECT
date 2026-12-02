import { create } from 'zustand';
import {
  clearStores, deleteItem, getMeta, loadAll, putItem, putMany, setMeta, STORES, type StoreName,
} from '@/lib/db';
import { buildDemoData, isDemoId } from '@/lib/demo';
import {
  type Activity, type CompanyPrep, type CompanyResearch, type Confidence, type Interview, type InterviewNote, type InterviewWorkspace,
  type Job, type JobResumeVersion, type JobStatus, type MockSession, type Project, type Question, type Resume, type Task,
} from '@/lib/types';
import { normalizeResumeVersion, suggestVersionName } from '@/lib/resumeVersion';
import { blobToDataUrl, dataUrlToBlob, isLinkedInUrl, nowIso, todayKey, uid } from '@/lib/utils';
import { createJobWorkspace, migrateLegacyPrepToJobs, normalizeWorkspace } from '@/lib/workspace';

export type Theme = 'dark' | 'light';
export interface Toast {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

type CoreKeys = 'jobs' | 'resumes' | 'interviews' | 'tasks' | 'activities';
const CORE_STORES: Record<CoreKeys, StoreName> = {
  jobs: 'jobs', resumes: 'resumes', interviews: 'interviews', tasks: 'tasks', activities: 'activities',
};
const LEGACY_PREP_STORES: readonly StoreName[] = ['questions', 'projects', 'companies', 'notes', 'mocks'];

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

  init: () => Promise<void>;
  setTheme: (t: Theme) => void;
  setSearch: (q: string) => void;
  toast: (message: string, tone?: Toast['tone']) => void;
  dismissToast: (id: string) => void;
  log: (type: Activity['type'], message: string, jobId?: string | null) => void;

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
  updateResume: (id: string, patch: Partial<Resume>) => void;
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

export const useStore = create<State>((set, get) => {
  const upsert = <K extends CoreKeys>(key: K, item: CoreState[K][number]) => {
    set((s) => {
      const list = s[key] as Array<{ id: string }>;
      const exists = list.some((x) => x.id === (item as { id: string }).id);
      const next = exists ? list.map((x) => (x.id === (item as { id: string }).id ? item : x)) : [item, ...list];
      return { [key]: next } as unknown as Partial<State>;
    });
    void persistQuiet(putItem(CORE_STORES[key] as never, item as never));
  };

  const remove = (key: CoreKeys, id: string) => {
    set((s) => ({ [key]: (s[key] as Array<{ id: string }>).filter((x) => x.id !== id) }) as unknown as Partial<State>);
    void persistQuiet(deleteItem(CORE_STORES[key], id));
  };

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

    async init() {
      try {
        let theme: Theme = 'dark';
        try {
          theme = localStorage.getItem('acc-theme') === 'light' ? 'light' : 'dark';
        } catch { /* storage blocked */ }

        const snap = await loadAll();
        let jobs = snap.jobs.map((j) => {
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

        snap.activities.sort((a, b) => b.at.localeCompare(a.at));
        set({ jobs, resumes: snap.resumes, interviews: snap.interviews, tasks: snap.tasks, activities: snap.activities, theme, ready: true, loadError: null });
        document.documentElement.classList.toggle('dark', theme === 'dark');
      } catch (e) {
        console.error(e);
        set({ ready: true, loadError: 'Local storage (IndexedDB) is unavailable in this browser context. Data cannot be saved.' });
      }
    },

    setTheme(theme) {
      set({ theme });
      document.documentElement.classList.toggle('dark', theme === 'dark');
      try {
        localStorage.setItem('acc-theme', theme);
      } catch { /* ignore */ }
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
      // Automatically create Interview Workspace if job starts in Interview status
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
        // Auto-create Interview Workspace when moving to Interview status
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
        // Handle kind change cleanly if user switches Technical <-> Behavioral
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
      const resume: Resume = {
        id: uid(), name: name.trim() || file?.name?.replace(/\.[^.]+$/, '') || 'Untitled Resume', fileName: file?.name ?? null, fileType: file?.type ?? null, fileSize: file?.size ?? null,
        file: file ?? null, text: body, archived: false, isDefault: first, createdAt: nowIso(),
      };
      upsert('resumes', resume);
      get().log('resume', `Added resume "${resume.name}"`);
      return resume;
    },
    updateResume(id, patch) {
      const r = get().resumes.find((x) => x.id === id);
      if (r) upsert('resumes', { ...r, ...patch });
    },
    setDefaultResume(id) {
      for (const r of get().resumes) if (r.isDefault !== (r.id === id)) upsert('resumes', { ...r, isDefault: r.id === id, archived: r.id === id ? false : r.archived });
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
      let nextFileName = rest.fileName !== undefined ? rest.fileName : cur.fileName;
      let nextFileType = rest.fileType !== undefined ? rest.fileType : cur.fileType;
      let nextFileSize = rest.fileSize !== undefined ? rest.fileSize : cur.fileSize;
      let nextText = rest.text !== undefined ? rest.text : cur.text;
      if (file) {
        nextFile = file;
        nextFileName = file.name;
        nextFileType = file.type;
        nextFileSize = file.size;
        if (!nextText.trim() && (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name))) {
          nextText = (await file.text()).slice(0, 50_000);
        }
      } else if (file === null) {
        nextFile = null;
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
      const iv: Interview = { ...input, id: uid() };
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
      if (iv) upsert('interviews', { ...iv, ...patch });
    },
    deleteInterview: (id) => remove('interviews', id),

    /* ---------------- tasks ---------------- */
    addTask(input) {
      const t: Task = {
        id: uid(), title: input.title.trim(), description: input.description ?? '', type: input.type ?? 'Follow-Up', priority: input.priority ?? 'Medium',
        dueDate: input.dueDate ?? todayKey(), status: 'Open', jobId: input.jobId ?? null, completedAt: null,
      };
      upsert('tasks', t);
      get().log('task', `Added task "${t.title}"`, t.jobId);
      return t;
    },
    updateTask(id, patch) {
      const t = get().tasks.find((x) => x.id === id);
      if (t) upsert('tasks', { ...t, ...patch });
    },
    toggleTask(id) {
      const t = get().tasks.find((x) => x.id === id);
      if (!t) return;
      const done = t.status === 'Open';
      upsert('tasks', { ...t, status: done ? 'Done' : 'Open', completedAt: done ? nowIso() : null });
      if (done) get().log('task', `Completed "${t.title}"`, t.jobId);
    },
    deleteTask: (id) => remove('tasks', id),

    /* ---------------- data management (preserves v2 legacy & v3 job-workspace migration) ---------------- */
    async exportData({ includeFiles }) {
      const s = get();
      const resumes = await Promise.all(
        s.resumes.map(async (r) => {
          const { file, ...rest } = r;
          const fileData = includeFiles && file && file.size <= 5 * 1024 * 1024 ? await blobToDataUrl(file) : null;
          return { ...rest, fileData };
        }),
      );
      const jobs = await Promise.all(
        s.jobs.map(async (j) => {
          if (!j.resumeVersion) return j;
          const { file, ...restRv } = j.resumeVersion;
          const fileData = includeFiles && file && file.size <= 5 * 1024 * 1024 ? await blobToDataUrl(file) : null;
          return { ...j, resumeVersion: { ...restRv, fileData } };
        }),
      );
      const payload = {
        app: 'ai-career-copilot',
        version: 3,
        exportedAt: nowIso(),
        includesFiles: includeFiles,
        data: { jobs, resumes, interviews: s.interviews, tasks: s.tasks, activities: s.activities },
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
        resumes.push({ ...rest, file: blob, text: rest.text ?? '', archived: !!rest.archived, isDefault: !!rest.isDefault });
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

      // Preserve legacy v2 backup migration path if top-level global prep arrays exist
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
      const fresh = await loadAll();
      fresh.activities.sort((a, b) => b.at.localeCompare(a.at));
      set({ jobs: fresh.jobs, resumes: fresh.resumes, interviews: fresh.interviews, tasks: fresh.tasks, activities: fresh.activities });
      get().log('data', mode === 'replace' ? 'Restored data from backup' : 'Imported data from JSON');
      return { counts: Object.fromEntries((Object.keys(incoming) as CoreKeys[]).map((k) => [k, incoming[k].length])) };
    },

    async loadDemo() {
      const demo = buildDemoData();
      for (const key of Object.keys(demo) as CoreKeys[]) await putMany(CORE_STORES[key] as never, demo[key] as never);
      const fresh = await loadAll();
      fresh.activities.sort((a, b) => b.at.localeCompare(a.at));
      set({ jobs: fresh.jobs, resumes: fresh.resumes, interviews: fresh.interviews, tasks: fresh.tasks, activities: fresh.activities });
    },

    async clearDemo() {
      const fresh = await loadAll();
      for (const key of Object.keys(CORE_STORES) as CoreKeys[]) {
        for (const item of fresh[key] as Array<{ id: string }>) if (isDemoId(item.id)) await deleteItem(CORE_STORES[key], item.id);
      }
      const after = await loadAll();
      after.activities.sort((a, b) => b.at.localeCompare(a.at));
      set({ jobs: after.jobs, resumes: after.resumes, interviews: after.interviews, tasks: after.tasks, activities: after.activities });
    },

    async clearAll() {
      await clearStores(STORES);
      await setMeta('jobWorkspacesMigratedV3', true);
      set({ ...EMPTY });
    },
  };
});
