import { JOB_STATUSES, type Activity, type Interview, type Job, type JobStatus, type Resume, type Task } from './types';
import { addDays, pct, todayKey } from './utils';
import { computeWorkspaceReadiness } from './workspace';

/** A job counts as "applied" once the user has applied (date set) or it sits beyond Wishlist. */
export const isApplied = (j: Job) => Boolean(j.dateApplied) || ['Applied', 'Follow-Up', 'Interview', 'Offer'].includes(j.status);

/** A job "reached interview" when in Interview/Offer, or it has any non-cancelled interview record. */
export function reachedInterview(j: Job, interviews: Interview[]) {
  return (
    j.status === 'Interview' ||
    j.status === 'Offer' ||
    j.statusHistory.some((h) => h.status === 'Interview') ||
    interviews.some((i) => i.jobId === j.id && i.status !== 'Cancelled')
  );
}

export interface Funnel {
  saved: number;
  applied: number;
  interviews: number;
  offers: number;
  rejected: number;
  applicationRate: number; // applied / saved
  responseRate: number; // (interview reached | rejected after applying) / applied
  interviewRate: number; // interview reached / applied
  offerRate: number; // offers / applied
  interviewConversion: number; // interview reached / applied
  offerConversion: number; // offers / interview reached
}

export function computeFunnel(jobs: Job[], interviews: Interview[]): Funnel {
  const saved = jobs.length;
  const applied = jobs.filter(isApplied).length;
  const interviewed = jobs.filter((j) => isApplied(j) && reachedInterview(j, interviews)).length;
  const offers = jobs.filter((j) => j.status === 'Offer').length;
  const rejected = jobs.filter((j) => j.status === 'Rejected').length;
  const responded = jobs.filter((j) => isApplied(j) && (reachedInterview(j, interviews) || (j.status === 'Rejected' && j.dateApplied))).length;
  return {
    saved,
    applied,
    interviews: interviewed,
    offers,
    rejected,
    applicationRate: pct(applied, saved),
    responseRate: pct(responded, applied),
    interviewRate: pct(interviewed, applied),
    offerRate: pct(offers, applied),
    interviewConversion: pct(interviewed, applied),
    offerConversion: pct(offers, interviewed),
  };
}

export function statusCounts(jobs: Job[]): Record<JobStatus, number> {
  const out = Object.fromEntries(JOB_STATUSES.map((s) => [s, 0])) as Record<JobStatus, number>;
  for (const j of jobs) out[j.status] += 1;
  return out;
}

export interface ResumeStat {
  id: string;
  name: string;
  applications: number;
  interviews: number;
  offers: number;
  rejections: number;
  interviewRate: number;
  offerPct: number;
  offerConversion: number;
  customVersions: number;
}

export function resumeStats(resumes: Resume[], jobs: Job[], interviews: Interview[]): ResumeStat[] {
  return resumes.map((r) => {
    const linked = jobs.filter((j) => j.resumeId === r.id || j.resumeVersion?.parentResumeId === r.id);
    const mine = linked.filter(isApplied);
    const ivs = mine.filter((j) => reachedInterview(j, interviews)).length;
    const offers = mine.filter((j) => j.status === 'Offer').length;
    const rejections = mine.filter((j) => j.status === 'Rejected').length;
    const customVersions = linked.filter((j) => Boolean(j.resumeVersion)).length;
    return {
      id: r.id,
      name: r.name,
      applications: mine.length,
      interviews: ivs,
      offers,
      rejections,
      interviewRate: pct(ivs, mine.length),
      offerPct: pct(offers, mine.length),
      offerConversion: pct(offers, ivs),
      customVersions,
    };
  });
}

export interface JobResumeVersionRow {
  jobId: string;
  company: string;
  role: string;
  status: JobStatus;
  versionId: string;
  versionName: string;
  parentResumeId: string | null;
  parentResumeName: string;
  createdAt: string;
  notes: string;
  emphasize: string[];
  reduceEmphasis: string[];
  fileName: string | null;
}

export function jobResumeVersionRows(jobs: Job[], resumes: Resume[]): JobResumeVersionRow[] {
  const byId = new Map(resumes.map((r) => [r.id, r]));
  return jobs
    .filter((j): j is Job & { resumeVersion: NonNullable<Job['resumeVersion']> } => Boolean(j.resumeVersion))
    .map((j) => {
      const v = j.resumeVersion;
      const parent = v.parentResumeId ? byId.get(v.parentResumeId) : undefined;
      return {
        jobId: j.id,
        company: j.company,
        role: j.role,
        status: j.status,
        versionId: v.id,
        versionName: v.versionName,
        parentResumeId: v.parentResumeId,
        parentResumeName: parent?.name ?? (v.parentResumeName || 'Standalone'),
        createdAt: v.createdAt,
        notes: v.notes,
        emphasize: v.emphasize,
        reduceEmphasis: v.reduceEmphasis,
        fileName: v.fileName,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface MonthPoint {
  key: string;
  label: string;
  applications: number;
  interviews: number;
  offers: number;
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function monthlyPerformance(jobs: Job[], interviews: Interview[], months = 6, now = new Date()): MonthPoint[] {
  const points: MonthPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    points.push({ key: monthKey(d), label: d.toLocaleDateString(undefined, { month: 'short' }), applications: 0, interviews: 0, offers: 0 });
  }
  const byKey = new Map(points.map((p) => [p.key, p]));
  for (const j of jobs) {
    if (j.dateApplied) {
      const p = byKey.get(monthKey(new Date(j.dateApplied)));
      if (p) p.applications += 1;
    }
    const offerAt = j.statusHistory.find((h) => h.status === 'Offer')?.at;
    if (offerAt) {
      const p = byKey.get(monthKey(new Date(offerAt)));
      if (p) p.offers += 1;
    }
  }
  for (const i of interviews) {
    if (i.status === 'Cancelled' || !i.date) continue;
    const p = byKey.get(monthKey(new Date(`${i.date}T00:00:00`)));
    if (p) p.interviews += 1;
  }
  return points;
}

export interface DayPoint {
  key: string;
  label: string;
  count: number;
}

export function activityTimeline(activities: Activity[], days = 14, now = new Date()): DayPoint[] {
  const pts: DayPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(now, -i);
    pts.push({ key: todayKey(d), label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), count: 0 });
  }
  const byKey = new Map(pts.map((p) => [p.key, p]));
  for (const a of activities) {
    const p = byKey.get(todayKey(new Date(a.at)));
    if (p) p.count += 1;
  }
  return pts;
}

export function followUpsPending(jobs: Job[], tasks: Task[]) {
  const openFollowUpTasks = tasks.filter((t) => t.status === 'Open' && (t.type === 'Follow-Up' || t.type === 'Recruiter Follow-Up')).length;
  const followUpJobs = jobs.filter((j) => j.status === 'Follow-Up').length;
  return Math.max(openFollowUpTasks, followUpJobs);
}

export function tasksDue(tasks: Task[], today = todayKey()) {
  return tasks.filter((t) => t.status === 'Open' && t.dueDate && t.dueDate <= today).length;
}

export type TaskView = 'today' | 'upcoming' | 'overdue' | 'completed';
export function taskView(t: Task, today = todayKey()): TaskView {
  if (t.status === 'Done') return 'completed';
  if (!t.dueDate || t.dueDate > today) return 'upcoming';
  return t.dueDate === today ? 'today' : 'overdue';
}

export interface JobWorkspaceStat {
  jobId: string;
  company: string;
  role: string;
  status: JobStatus;
  readinessPct: number;
  totalQuestions: number;
  practicedQuestions: number;
  mockCount: number;
  notesCount: number;
}

export interface WorkspaceSummary {
  workspaceCount: number;
  totalQuestions: number;
  practicedQuestions: number;
  totalProjects: number;
  totalMocks: number;
  totalNotes: number;
  avgReadinessPct: number;
  byJob: JobWorkspaceStat[];
}

/** Aggregates Interview Workspace readiness and preparation metrics across all jobs. */
export function workspaceAnalytics(jobs: Job[]): WorkspaceSummary {
  const withWs = jobs.filter((j) => Boolean(j.interviewWorkspace));
  const byJob: JobWorkspaceStat[] = withWs.map((j) => {
    const r = computeWorkspaceReadiness(j.interviewWorkspace);
    return {
      jobId: j.id,
      company: j.company,
      role: j.role,
      status: j.status,
      readinessPct: r.overallPct,
      totalQuestions: r.totalQuestions,
      practicedQuestions: r.practicedQuestions,
      mockCount: r.mockCount,
      notesCount: j.interviewWorkspace?.interviewNotes.length ?? 0,
    };
  });
  const totalQuestions = byJob.reduce((s, x) => s + x.totalQuestions, 0);
  const practicedQuestions = byJob.reduce((s, x) => s + x.practicedQuestions, 0);
  const totalProjects = withWs.reduce((s, j) => s + (j.interviewWorkspace?.projects.length ?? 0), 0);
  const totalMocks = byJob.reduce((s, x) => s + x.mockCount, 0);
  const totalNotes = byJob.reduce((s, x) => s + x.notesCount, 0);
  const avgReadinessPct = byJob.length ? Math.round(byJob.reduce((s, x) => s + x.readinessPct, 0) / byJob.length) : 0;
  return { workspaceCount: withWs.length, totalQuestions, practicedQuestions, totalProjects, totalMocks, totalNotes, avgReadinessPct, byJob };
}
