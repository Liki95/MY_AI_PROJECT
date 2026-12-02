import { describe, expect, it } from 'vitest';
import { activityTimeline, computeFunnel, jobResumeVersionRows, monthlyPerformance, resumeStats, statusCounts, taskView, tasksDue } from './analytics';
import { resolveJobResume, suggestVersionName } from './resumeVersion';
import type { Interview, Job, Resume, Task } from './types';
import { isLinkedInUrl, normalizeUrl } from './utils';

const job = (p: Partial<Job>): Job => ({
  id: Math.random().toString(36).slice(2), company: 'Acme', role: 'QA', url: '', source: 'Other', location: '', workType: 'Remote', salary: '',
  resumeId: null, dateSaved: '2026-01-01T00:00:00Z', dateApplied: null, notes: '', jobDescription: '', status: 'Wishlist', statusHistory: [], updatedAt: '2026-01-01T00:00:00Z', ...p,
});
const interview = (p: Partial<Interview>): Interview => ({
  id: Math.random().toString(36).slice(2), jobId: null, company: 'Acme', role: 'QA', round: 'HR', date: '2026-02-10', time: '10:00', mode: 'Video', meetingLink: '', status: 'Scheduled', outcome: 'Pending', notes: '', ...p,
});

describe('analytics', () => {
  const jobs = [
    job({ status: 'Wishlist' }),
    job({ status: 'Applied', dateApplied: '2026-02-01T00:00:00Z' }),
    job({ status: 'Interview', dateApplied: '2026-02-02T00:00:00Z' }),
    job({ status: 'Offer', dateApplied: '2026-02-03T00:00:00Z', statusHistory: [{ status: 'Offer', at: '2026-02-20T00:00:00Z' }] }),
    job({ status: 'Rejected', dateApplied: '2026-02-04T00:00:00Z' }),
  ];

  it('computes funnel counts and conversions', () => {
    const f = computeFunnel(jobs, []);
    expect(f.saved).toBe(5);
    expect(f.applied).toBe(4); // wishlist excluded
    expect(f.interviews).toBe(2); // Interview + Offer
    expect(f.offers).toBe(1);
    expect(f.responseRate).toBe(75); // interview, offer, rejected(after applying) of 4 applied
    expect(f.interviewConversion).toBe(50);
    expect(f.offerConversion).toBe(50);
  });

  it('returns zeros (not NaN) for empty data', () => {
    const f = computeFunnel([], []);
    expect(f.applicationRate).toBe(0);
    expect(f.offerConversion).toBe(0);
  });

  it('counts interview records as reaching the interview stage', () => {
    const a = job({ status: 'Applied', dateApplied: '2026-02-01T00:00:00Z' });
    expect(computeFunnel([a], [interview({ jobId: a.id })]).interviews).toBe(1);
    expect(computeFunnel([a], [interview({ jobId: a.id, status: 'Cancelled' })]).interviews).toBe(0);
  });

  it('counts jobs per status', () => {
    const c = statusCounts(jobs);
    expect(c.Applied).toBe(1);
    expect(c['Follow-Up']).toBe(0);
  });

  it('computes resume effectiveness including derived job-specific resume versions', () => {
    const resumes: Resume[] = [{ id: 'r1', name: 'QA Lead Master', fileName: null, fileType: null, fileSize: null, file: null, text: 'Master text', archived: false, isDefault: true, createdAt: '' }];
    const js = [
      job({ resumeId: 'r1', status: 'Applied', dateApplied: '2026-02-01T00:00:00Z' }),
      job({
        resumeId: null,
        status: 'Offer',
        dateApplied: '2026-02-01T00:00:00Z',
        resumeVersion: {
          id: 'rv1',
          versionName: 'Microsoft_Senior_QA_Engineer_Resume',
          parentResumeId: 'r1',
          parentResumeName: 'QA Lead Master',
          fileName: null,
          fileType: null,
          fileSize: null,
          file: null,
          text: 'Tailored Playwright text',
          emphasize: ['Playwright', 'CI/CD'],
          reduceEmphasis: ['Manual Testing'],
          notes: 'Emphasized automation',
          createdAt: '2026-02-01T00:00:00Z',
          updatedAt: '2026-02-01T00:00:00Z',
        },
      }),
      job({ resumeId: 'r1', status: 'Rejected', dateApplied: '2026-02-02T00:00:00Z' }),
      job({ resumeId: 'r1', status: 'Wishlist' }),
    ];
    const [s] = resumeStats(resumes, js, []);
    expect(s).toMatchObject({ applications: 3, interviews: 1, offers: 1, rejections: 1, interviewRate: 33, offerPct: 33, offerConversion: 100, customVersions: 1 });
    expect(jobResumeVersionRows(js, resumes)).toHaveLength(1);
    expect(suggestVersionName('Microsoft', 'Senior QA Engineer')).toBe('Microsoft_Senior_QA_Engineer_Resume');
    expect(resolveJobResume(js[1], resumes)).toMatchObject({ displayName: 'Microsoft_Senior_QA_Engineer_Resume', isCustomVersion: true, effectiveText: 'Tailored Playwright text' });
  });

  it('buckets monthly performance', () => {
    const now = new Date(2026, 1, 15);
    const pts = monthlyPerformance(jobs, [interview({ date: '2026-02-10' })], 3, now);
    const feb = pts.find((p) => p.key === '2026-02')!;
    expect(pts).toHaveLength(3);
    expect(feb.applications).toBe(4);
    expect(feb.interviews).toBe(1);
    expect(feb.offers).toBe(1);
  });

  it('builds a fixed-length activity timeline', () => {
    expect(activityTimeline([], 14)).toHaveLength(14);
  });

  it('classifies tasks into views', () => {
    const t = (p: Partial<Task>): Task => ({ id: '1', title: 't', description: '', type: 'Follow-Up', priority: 'Low', dueDate: '2026-03-10', status: 'Open', jobId: null, completedAt: null, ...p });
    expect(taskView(t({}), '2026-03-10')).toBe('today');
    expect(taskView(t({ dueDate: '2026-03-09' }), '2026-03-10')).toBe('overdue');
    expect(taskView(t({ dueDate: '2026-03-11' }), '2026-03-10')).toBe('upcoming');
    expect(taskView(t({ status: 'Done' }), '2026-03-10')).toBe('completed');
    expect(tasksDue([t({ dueDate: '2026-03-09' }), t({ dueDate: '2026-03-12' })], '2026-03-10')).toBe(1);
  });
});

describe('url helpers', () => {
  it('detects LinkedIn URLs', () => {
    expect(isLinkedInUrl('https://www.linkedin.com/jobs/view/123')).toBe(true);
    expect(isLinkedInUrl('https://linkedin.com/jobs/123')).toBe(true);
    expect(isLinkedInUrl('https://notlinkedin.com/jobs')).toBe(false);
    expect(isLinkedInUrl('garbage')).toBe(false);
  });
  it('normalises URLs', () => {
    expect(normalizeUrl('linkedin.com/jobs/1')).toBe('https://linkedin.com/jobs/1');
    expect(normalizeUrl('not a url')).toBe('');
    expect(normalizeUrl('')).toBe('');
  });
});
