import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { workspaceAnalytics } from '@/lib/analytics';
import { useStore } from './useStore';

beforeAll(async () => {
  (globalThis as unknown as { document: { documentElement: { classList: { toggle: () => void } } } }).document = {
    documentElement: { classList: { toggle: () => {} } },
  };
  await useStore.getState().init();
});

describe('useStore job-specific interview workspaces & persistence', () => {
  it('auto-creates a job-specific Interview Workspace when moving a job to Interview', () => {
    const job = useStore.getState().addJob({
      company: 'Microsoft',
      role: 'Senior QA Engineer',
      url: 'https://www.linkedin.com/jobs/view/123456',
      jobDescription: 'Playwright automation, REST API testing, CI/CD pipelines.',
    });
    expect(job.source).toBe('LinkedIn');
    expect(job.interviewWorkspace).toBeUndefined();

    useStore.getState().moveJob(job.id, 'Interview');
    const updated = useStore.getState().jobs.find((x) => x.id === job.id)!;
    expect(updated.status).toBe('Interview');
    expect(updated.interviewWorkspace).toBeDefined();
    expect(updated.interviewWorkspace!.technicalQuestions.length).toBeGreaterThan(0);
    expect(updated.interviewWorkspace!.behavioralQuestions.length).toBeGreaterThan(0);
  });

  it('keeps Interview Workspaces isolated per job', () => {
    const jobA = useStore.getState().addJob({ company: 'Stripe', role: 'SDET', status: 'Interview' });
    const jobB = useStore.getState().addJob({ company: 'Shopify', role: 'QA Lead', status: 'Interview' });

    useStore.getState().addWorkspaceQuestion(jobA.id, { kind: 'technical', category: 'API Testing', question: 'How do you test Stripe webhooks?' });
    useStore.getState().updateWorkspaceCompanyResearch(jobA.id, { focusAreas: ['Payments', 'Webhooks'], researchNotes: 'Strong API-first culture' });
    useStore.getState().updateWorkspaceFollowUpNotes(jobA.id, 'Send thank-you note to hiring manager');

    const freshA = useStore.getState().jobs.find((j) => j.id === jobA.id)!;
    const freshB = useStore.getState().jobs.find((j) => j.id === jobB.id)!;

    expect(freshA.interviewWorkspace!.technicalQuestions.some((q) => q.question.includes('Stripe webhooks'))).toBe(true);
    expect(freshB.interviewWorkspace!.technicalQuestions.some((q) => q.question.includes('Stripe webhooks'))).toBe(false);
    expect(freshA.interviewWorkspace!.companyResearch.focusAreas).toEqual(['Payments', 'Webhooks']);
    expect(freshB.interviewWorkspace!.companyResearch.focusAreas).toEqual([]);
    expect(freshA.interviewWorkspace!.followUpNotes).toContain('thank-you');
    expect(freshB.interviewWorkspace!.followUpNotes).toBe('');
  });

  it('computes workspace analytics across jobs', () => {
    const summary = workspaceAnalytics(useStore.getState().jobs);
    expect(summary.workspaceCount).toBeGreaterThanOrEqual(3);
    expect(summary.totalQuestions).toBeGreaterThan(0);
  });

  it('loads and clears demo data without removing user jobs', async () => {
    await useStore.getState().loadDemo();
    expect(useStore.getState().jobs.some((j) => j.id === 'demo-j1' && Boolean(j.interviewWorkspace))).toBe(true);
    await useStore.getState().clearDemo();
    expect(useStore.getState().jobs.some((j) => j.id.startsWith('demo-'))).toBe(false);
    expect(useStore.getState().jobs.some((j) => j.company === 'Microsoft')).toBe(true);
  });

  it('creates, updates, persists, and preserves job-specific resume versions', async () => {
    const master = await useStore.getState().addResume({ name: 'QA Lead Master Resume', text: 'Master QA Lead summary with Playwright and Java' });
    const job = useStore.getState().addJob({ company: 'Amazon', role: 'SDET II', resumeId: master.id, status: 'Applied' });

    const created = await useStore.getState().createJobResumeVersion(job.id, {
      parentResumeId: master.id,
      emphasize: ['Java', 'API Testing'],
      reduceEmphasis: ['Manual Testing'],
      notes: 'Emphasized Java DSA & distributed API testing for Amazon loop.',
    });
    expect(created).not.toBeNull();
    expect(created!.versionName).toBe('Amazon_SDET_II_Resume');
    expect(created!.text).toContain('Master QA Lead summary');

    await useStore.getState().updateJobResumeVersion(job.id, { notes: 'Updated customization notes for Technical 1' });
    const updatedJob = useStore.getState().jobs.find((j) => j.id === job.id)!;
    expect(updatedJob.resumeVersion!.notes).toBe('Updated customization notes for Technical 1');

    // Deleting master resume preserves the job-specific version with parentResumeId cleared
    useStore.getState().deleteResume(master.id);
    const afterMasterDel = useStore.getState().jobs.find((j) => j.id === job.id)!;
    expect(afterMasterDel.resumeVersion).toBeDefined();
    expect(afterMasterDel.resumeVersion!.parentResumeId).toBeNull();
    expect(afterMasterDel.resumeVersion!.parentResumeName).toBe('QA Lead Master Resume');
  });

  it('migrates legacy v2 global prep backups into job-specific workspaces on import', async () => {
    const legacyBackup = {
      app: 'ai-career-copilot',
      version: 2,
      exportedAt: new Date().toISOString(),
      data: {
        jobs: [
          {
            id: 'legacy-j1', company: 'Google', role: 'SET', url: 'https://linkedin.com/jobs/1', source: 'LinkedIn',
            location: 'Remote', workType: 'Remote', salary: '', resumeId: null, dateSaved: new Date().toISOString(),
            dateApplied: new Date().toISOString(), notes: '', jobDescription: '', status: 'Interview', statusHistory: [], updatedAt: new Date().toISOString(),
          },
        ],
        resumes: [],
        interviews: [],
        tasks: [],
        activities: [],
        companies: [{ id: 'c1', company: 'Google', role: 'SET', researchNotes: 'Focus on scalability', focusAreas: ['Scale'], experiences: '', importantTopics: 'Systems' }],
        notes: [{ id: 'n1', company: 'Google', role: 'SET', round: 'Technical 1', questionsAsked: 'Design test infra', answersGiven: 'Sharded runners', feedback: 'Positive', lessons: '', createdAt: new Date().toISOString() }],
        projects: [{ id: 'p1', name: 'Test Grid', domain: 'Infra', responsibilities: 'Owner', challenges: '', achievements: '', technologies: 'K8s', questionsAsked: '', lessonsLearned: '' }],
      },
    };
    const file = new File([JSON.stringify(legacyBackup)], 'legacy-v2.json', { type: 'application/json' });
    await useStore.getState().importData(file, 'replace');

    const migrated = useStore.getState().jobs.find((j) => j.id === 'legacy-j1')!;
    expect(migrated.interviewWorkspace).toBeDefined();
    expect(migrated.interviewWorkspace!.companyResearch.researchNotes).toBe('Focus on scalability');
    expect(migrated.interviewWorkspace!.interviewNotes).toHaveLength(1);
    expect(migrated.interviewWorkspace!.projects).toHaveLength(1);

    // Export backup and re-import roundtrip
    const exportedBlob = await useStore.getState().exportData({ includeFiles: false });
    const exportedText = await exportedBlob.text();
    expect(JSON.parse(exportedText).version).toBeGreaterThanOrEqual(3);
    await useStore.getState().clearAll();
    expect(useStore.getState().jobs).toHaveLength(0);
    await useStore.getState().importData(new File([exportedText], 'v3.json', { type: 'application/json' }), 'replace');
    expect(useStore.getState().jobs[0].interviewWorkspace!.companyResearch.researchNotes).toBe('Focus on scalability');
  });
});
