import { STARTER_QUESTIONS } from './seedQuestions';
import type { CompanyPrep, CompanyResearch, Interview, InterviewNote, InterviewWorkspace, Job, MockSession, Project, Question } from './types';
import { nowIso, pct, uid } from './utils';

export const emptyCompanyResearch = (): CompanyResearch => ({
  researchNotes: '',
  focusAreas: [],
  experiences: '',
  importantTopics: '',
});

/**
 * Picks starter technical & behavioral questions tailored to the job's role, description,
 * company, and job-specific resume version (emphasize skills & text),
 * cloned with job-scoped IDs so each job owns its own independent preparation state.
 */
export function createJobWorkspace(
  job: Pick<Job, 'id' | 'company' | 'role' | 'jobDescription' | 'notes' | 'resumeVersion'>,
  opts?: { seed?: boolean },
): InterviewWorkspace {
  const now = nowIso();
  const seed = opts?.seed !== false;
  let technicalQuestions: Question[] = [];
  let behavioralQuestions: Question[] = [];

  if (seed) {
    const resumeCtx = job.resumeVersion
      ? `${job.resumeVersion.emphasize.join(' ')} ${job.resumeVersion.notes} ${job.resumeVersion.text.slice(0, 600)}`
      : '';
    const corpus = `${job.company} ${job.role} ${job.jobDescription} ${job.notes} ${resumeCtx}`.toLowerCase();
    const techPool = STARTER_QUESTIONS.filter((q) => q.kind === 'technical');
    const behPool = STARTER_QUESTIONS.filter((q) => q.kind === 'behavioral');

    const scoreQ = (q: Question) => {
      let score = 0;
      if (corpus.includes(q.category.toLowerCase())) score += 3;
      for (const t of q.tags) if (corpus.includes(t.toLowerCase())) score += 2;
      return score;
    };

    const rankedTech = [...techPool].sort((a, b) => scoreQ(b) - scoreQ(a));
    const matchesTech = rankedTech.filter((q) => scoreQ(q) > 0);
    const pickedTech = matchesTech.length >= 4 ? matchesTech.slice(0, 10) : rankedTech.slice(0, 8);

    const rankedBeh = [...behPool].sort((a, b) => scoreQ(b) - scoreQ(a));
    const pickedBeh = rankedBeh.slice(0, 6);

    technicalQuestions = pickedTech.map((q) => ({ ...q, id: `${job.id}-q-${uid().slice(0, 8)}`, lastReviewed: null, confidence: 'Low', notes: '' }));
    behavioralQuestions = pickedBeh.map((q) => ({ ...q, id: `${job.id}-q-${uid().slice(0, 8)}`, lastReviewed: null, confidence: 'Low', notes: '' }));
  }

  return {
    createdAt: now,
    updatedAt: now,
    technicalQuestions,
    behavioralQuestions,
    projects: [],
    companyResearch: emptyCompanyResearch(),
    mockSessions: [],
    interviewNotes: [],
    followUpNotes: '',
  };
}

/** Normalizes any partially-populated workspace object (e.g. from older backups). */
export function normalizeWorkspace(ws: Partial<InterviewWorkspace> | undefined): InterviewWorkspace | undefined {
  if (!ws || typeof ws !== 'object') return undefined;
  const now = nowIso();
  return {
    createdAt: typeof ws.createdAt === 'string' ? ws.createdAt : now,
    updatedAt: typeof ws.updatedAt === 'string' ? ws.updatedAt : now,
    technicalQuestions: Array.isArray(ws.technicalQuestions) ? ws.technicalQuestions : [],
    behavioralQuestions: Array.isArray(ws.behavioralQuestions) ? ws.behavioralQuestions : [],
    projects: Array.isArray(ws.projects) ? ws.projects : [],
    companyResearch: {
      researchNotes: ws.companyResearch?.researchNotes ?? '',
      focusAreas: Array.isArray(ws.companyResearch?.focusAreas) ? ws.companyResearch.focusAreas : [],
      experiences: ws.companyResearch?.experiences ?? '',
      importantTopics: ws.companyResearch?.importantTopics ?? '',
    },
    mockSessions: Array.isArray(ws.mockSessions) ? ws.mockSessions : [],
    interviewNotes: Array.isArray(ws.interviewNotes) ? ws.interviewNotes : [],
    followUpNotes: typeof ws.followUpNotes === 'string' ? ws.followUpNotes : '',
  };
}

/**
 * Non-destructive migration from legacy global prep stores (questions, projects, companies, notes, mocks)
 * into job-specific Interview Workspaces.
 */
export function migrateLegacyPrepToJobs(
  jobs: Job[],
  interviews: Interview[],
  legacy: {
    questions?: Question[];
    projects?: Project[];
    companies?: CompanyPrep[];
    notes?: InterviewNote[];
    mocks?: MockSession[];
  },
): { jobs: Job[]; changed: boolean } {
  let changed = false;
  const next = jobs.map((j) => {
    const norm = normalizeWorkspace(j.interviewWorkspace);
    return norm ? { ...j, interviewWorkspace: norm } : { ...j };
  });

  const hasInterview = (j: Job) => j.status === 'Interview' || j.status === 'Offer' || interviews.some((i) => i.jobId === j.id);
  const ensure = (j: Job) => {
    if (!j.interviewWorkspace) {
      j.interviewWorkspace = createJobWorkspace(j);
      changed = true;
    }
    return j.interviewWorkspace;
  };

  // Auto-create workspaces for jobs already in Interview stage
  for (const j of next) {
    if (j.status === 'Interview' && !j.interviewWorkspace) ensure(j);
  }

  const findTargetByCompany = (company: string) => {
    const key = company.trim().toLowerCase();
    return next.find((j) => j.company.trim().toLowerCase() === key && hasInterview(j)) ?? next.find((j) => j.company.trim().toLowerCase() === key);
  };
  const fallbackTarget = next.find(hasInterview) ?? next[0];

  // Migrate legacy company research by matching company name
  for (const c of legacy.companies ?? []) {
    const target = findTargetByCompany(c.company) ?? fallbackTarget;
    if (!target) continue;
    const ws = ensure(target);
    if (!ws.companyResearch.researchNotes && c.researchNotes) {
      ws.companyResearch = {
        researchNotes: c.researchNotes,
        focusAreas: c.focusAreas ?? [],
        experiences: c.experiences ?? '',
        importantTopics: c.importantTopics ?? '',
      };
      changed = true;
    }
  }

  // Migrate legacy interview notes by company name
  for (const n of legacy.notes ?? []) {
    const target = findTargetByCompany(n.company) ?? fallbackTarget;
    if (!target) continue;
    const ws = ensure(target);
    if (!ws.interviewNotes.some((x) => x.id === n.id)) {
      ws.interviewNotes = [n, ...ws.interviewNotes];
      changed = true;
    }
  }

  // Migrate legacy custom (non-builtin) questions, projects, and mock sessions to the primary interview job
  const customQs = (legacy.questions ?? []).filter((q) => !q.builtin || q.lastReviewed || q.notes);
  if (fallbackTarget && customQs.length) {
    const ws = ensure(fallbackTarget);
    for (const q of customQs) {
      const list = q.kind === 'behavioral' ? ws.behavioralQuestions : ws.technicalQuestions;
      if (!list.some((x) => x.id === q.id || x.question === q.question)) {
        list.push(q);
        changed = true;
      }
    }
  }
  if (fallbackTarget && (legacy.projects?.length ?? 0) > 0) {
    const ws = ensure(fallbackTarget);
    for (const p of legacy.projects ?? []) {
      if (!ws.projects.some((x) => x.id === p.id)) {
        ws.projects.push(p);
        changed = true;
      }
    }
  }
  if (fallbackTarget && (legacy.mocks?.length ?? 0) > 0) {
    const ws = ensure(fallbackTarget);
    for (const m of legacy.mocks ?? []) {
      if (!ws.mockSessions.some((x) => x.id === m.id)) {
        ws.mockSessions.push(m);
        changed = true;
      }
    }
  }

  return { jobs: next, changed };
}

export interface WorkspaceReadiness {
  totalQuestions: number;
  practicedQuestions: number;
  highConfidence: number;
  confidencePct: number;
  technicalPct: number;
  behavioralPct: number;
  companyResearchPct: number;
  overallPct: number;
  mockCount: number;
}

const confidenceScore = (q: Question) => (q.confidence === 'High' ? 100 : q.confidence === 'Medium' ? 60 : q.lastReviewed ? 25 : 0);

/** Computes job-specific readiness breakdown (Technical, Behavioral, Company Research, Overall). */
export function computeWorkspaceReadiness(ws: InterviewWorkspace | undefined): WorkspaceReadiness {
  if (!ws) {
    return { totalQuestions: 0, practicedQuestions: 0, highConfidence: 0, confidencePct: 0, technicalPct: 0, behavioralPct: 0, companyResearchPct: 0, overallPct: 0, mockCount: 0 };
  }
  const all = [...ws.technicalQuestions, ...ws.behavioralQuestions];
  const practicedQuestions = all.filter((q) => q.lastReviewed !== null || q.confidence !== 'Low').length;
  const highConfidence = all.filter((q) => q.confidence === 'High').length;
  const avg = (list: Question[]) => (list.length ? Math.round(list.reduce((s, q) => s + confidenceScore(q), 0) / list.length) : 0);

  const technicalPct = avg(ws.technicalQuestions);
  const behavioralPct = avg(ws.behavioralQuestions);
  const confidencePct = pct(highConfidence, all.length);

  const cr = ws.companyResearch;
  const crChecks = [cr.researchNotes.trim().length > 0, cr.focusAreas.length > 0, cr.importantTopics.trim().length > 0, cr.experiences.trim().length > 0 || ws.projects.length > 0];
  const companyResearchPct = pct(crChecks.filter(Boolean).length, crChecks.length);

  const overallPct = Math.round(technicalPct * 0.45 + behavioralPct * 0.35 + companyResearchPct * 0.2);
  return {
    totalQuestions: all.length,
    practicedQuestions,
    highConfidence,
    confidencePct,
    technicalPct,
    behavioralPct,
    companyResearchPct,
    overallPct,
    mockCount: ws.mockSessions.length,
  };
}
