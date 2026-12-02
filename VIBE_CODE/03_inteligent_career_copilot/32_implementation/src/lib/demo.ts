import type { Activity, Interview, Job, JobStatus, Resume, Snapshot, Task } from './types';
import { addDays, todayKey } from './utils';
import { createJobWorkspace } from './workspace';

/** Demo data for presentations/testing. Every id starts with "demo-" so it can be removed cleanly. */
export const isDemoId = (id: string) => id.startsWith('demo-');

export function buildDemoData(now = new Date()): Pick<Snapshot, 'jobs' | 'resumes' | 'interviews' | 'tasks' | 'activities'> {
  const iso = (daysAgo: number) => addDays(now, -daysAgo).toISOString();
  const day = (offset: number) => todayKey(addDays(now, offset));

  const resumes: Resume[] = [
    { id: 'demo-r1', name: 'QA Lead Resume', fileName: null, fileType: null, fileSize: null, file: null, text: 'QA Lead with 9 years in test strategy, Playwright, Selenium, Java, REST API testing, CI/CD with GitHub Actions and Jenkins, mentoring teams and Agile delivery.', archived: false, isDefault: true, createdAt: iso(60) },
    { id: 'demo-r2', name: 'Playwright Automation Resume', fileName: null, fileType: null, fileSize: null, file: null, text: 'SDET focused on Playwright with TypeScript, API automation, Docker, parallel execution, flaky test reduction and CI pipelines.', archived: false, isDefault: false, createdAt: iso(45) },
    { id: 'demo-r3', name: 'Engineering Manager Resume', fileName: null, fileType: null, fileSize: null, file: null, text: '', archived: false, isDefault: false, createdAt: iso(30) },
  ];

  type J = [id: string, company: string, role: string, status: JobStatus, resumeId: string, savedAgo: number, appliedAgo: number | null, workType: Job['workType'], location: string, salary: string];
  const rows: J[] = [
    ['demo-j1', 'Microsoft', 'Senior QA Engineer', 'Interview', 'demo-r2', 40, 32, 'Hybrid', 'Hyderabad, IN', '₹40–55 LPA'],
    ['demo-j2', 'Atlassian', 'SDET II', 'Offer', 'demo-r2', 55, 48, 'Remote', 'Remote — India', '₹45–60 LPA'],
    ['demo-j3', 'Stripe', 'QA Automation Lead', 'Applied', 'demo-r1', 12, 9, 'Remote', 'Remote', '$110–140k'],
    ['demo-j4', 'Google', 'Software Engineer in Test', 'Follow-Up', 'demo-r2', 25, 20, 'On-site', 'Bengaluru, IN', '₹50–70 LPA'],
    ['demo-j5', 'Shopify', 'Staff QA Engineer', 'Wishlist', 'demo-r1', 4, null, 'Remote', 'Remote', ''],
    ['demo-j6', 'Netflix', 'Test Engineering Manager', 'Wishlist', 'demo-r3', 2, null, 'Hybrid', 'Los Gatos, US', ''],
    ['demo-j7', 'Uber', 'Senior SDET', 'Rejected', 'demo-r1', 70, 62, 'On-site', 'Bengaluru, IN', '₹35–48 LPA'],
    ['demo-j8', 'Adobe', 'QA Lead', 'Applied', 'demo-r1', 8, 6, 'Hybrid', 'Noida, IN', '₹38–50 LPA'],
    ['demo-j9', 'Salesforce', 'Automation Architect', 'Interview', 'demo-r2', 30, 24, 'Hybrid', 'Hyderabad, IN', '₹55–75 LPA'],
    ['demo-j10', 'Zoho', 'QA Engineer', 'Rejected', 'demo-r1', 90, 84, 'On-site', 'Chennai, IN', ''],
    ['demo-j11', 'Thoughtworks', 'Quality Analyst Lead', 'Applied', 'demo-r1', 5, 3, 'Remote', 'Remote — India', ''],
  ];

  const jobs: Job[] = rows.map(([id, company, role, status, resumeId, savedAgo, appliedAgo, workType, location, salary], i) => {
    const dateApplied = appliedAgo === null ? null : iso(appliedAgo);
    const history: Job['statusHistory'] = [{ status: 'Wishlist', at: iso(savedAgo) }];
    if (dateApplied) history.push({ status: 'Applied', at: dateApplied });
    if (['Interview', 'Offer'].includes(status)) history.push({ status: 'Interview', at: iso(Math.max((appliedAgo ?? 10) - 8, 1)) });
    if (status === 'Offer') history.push({ status: 'Offer', at: iso(3) });
    if (status === 'Follow-Up') history.push({ status: 'Follow-Up', at: iso(4) });
    if (status === 'Rejected') history.push({ status: 'Rejected', at: iso(Math.max((appliedAgo ?? 10) - 14, 1)) });
    return {
      id, company, role, url: `https://www.linkedin.com/jobs/view/${3900000000 + i * 7919}`, source: 'LinkedIn', location, workType, salary, resumeId, dateSaved: iso(savedAgo), dateApplied,
      notes: '', jobDescription: '', status, statusHistory: history, updatedAt: iso(Math.min(savedAgo, 5)),
    };
  });

  // Enrich demo jobs with Job-Specific Resume Versions + Interview Workspaces
  jobs[0].jobDescription = 'Looking for a Senior QA Engineer experienced with Playwright, REST API testing, CI/CD quality gates, Docker, and mentoring Agile teams.';
  jobs[0].resumeVersion = {
    id: 'demo-rv1',
    versionName: 'Microsoft_Senior_QA_Engineer_Resume',
    parentResumeId: 'demo-r2',
    parentResumeName: 'Playwright Automation Resume',
    fileName: 'Microsoft_Senior_QA_Engineer_Resume.pdf',
    fileType: 'application/pdf',
    fileSize: null,
    file: null,
    text: 'Senior QA Engineer specializing in Playwright + TypeScript framework architecture, REST API contract testing, Azure CI/CD quality gates, Dockerized parallel execution, and mentoring Agile QA squads.',
    emphasize: ['Playwright', 'API Testing', 'CI/CD', 'Automation Framework Design'],
    reduceEmphasis: ['Manual Testing'],
    notes: 'Highlighted Playwright parallelization (40% faster CI runs) and RCA Agent triage impact for Microsoft engineering loop.',
    createdAt: iso(33),
    updatedAt: iso(32),
  };
  const msWs = createJobWorkspace(jobs[0]);
  msWs.technicalQuestions = msWs.technicalQuestions.map((q, i) => ({
    ...q,
    confidence: i < 4 ? 'High' : i < 6 ? 'Medium' : 'Low',
    lastReviewed: i < 6 ? iso(i + 1) : null,
  }));
  msWs.behavioralQuestions = msWs.behavioralQuestions.map((q, i) => ({
    ...q,
    confidence: i < 3 ? 'High' : 'Medium',
    lastReviewed: iso(i + 2),
  }));
  msWs.projects = [
    { id: 'demo-p1', name: 'RCA Agent', domain: 'AI / DevOps', responsibilities: 'Designed automated root-cause analysis for failed test runs.', challenges: 'Noisy logs and flaky signals.', achievements: 'Cut triage time by ~40%.', technologies: 'TypeScript, Playwright, LLM APIs', questionsAsked: 'How did you reduce false positives?', lessonsLearned: 'Start with a small labeled failure set.' },
    { id: 'demo-p2', name: 'Healthcare Platform', domain: 'Healthcare', responsibilities: 'Owned QA strategy and API automation for a patient portal.', challenges: 'HIPAA-driven test data constraints.', achievements: 'Release cycle from monthly to weekly.', technologies: 'Java, RestAssured, Selenium, Jenkins', questionsAsked: 'How did you handle sensitive data?', lessonsLearned: 'Synthetic data generators pay off early.' },
  ];
  msWs.companyResearch = {
    researchNotes: 'Strong engineering culture; values growth mindset, reliability at scale, and customer obsession.',
    focusAreas: ['Playwright', 'API Testing', 'Leadership', 'Automation Architecture'],
    experiences: 'HR screen was collaborative; Technical 1 focuses on framework architecture and live debugging.',
    importantTopics: 'Test strategy, flaky test quarantine, CI quality gates, cross-team quality ownership.',
  };
  msWs.mockSessions = [{ id: 'demo-m1', category: 'All Technical', date: iso(2), total: 5, highConfidence: 4, results: [] }];
  msWs.followUpNotes = 'Send thank-you email after Technical 1 highlighting Playwright parallelization metrics.';
  jobs[0].interviewWorkspace = msWs;

  jobs[1].jobDescription = 'We are hiring an SDET to build Playwright and TypeScript test automation, own CI pipelines in Docker, test REST APIs, reduce flaky tests and mentor engineers in an Agile team.';
  jobs[1].resumeVersion = {
    id: 'demo-rv2',
    versionName: 'Atlassian_SDET_II_Resume',
    parentResumeId: 'demo-r2',
    parentResumeName: 'Playwright Automation Resume',
    fileName: 'Atlassian_SDET_II_Resume.pdf',
    fileType: 'application/pdf',
    fileSize: null,
    file: null,
    text: 'SDET II focused on Playwright + TypeScript test automation, Dockerized CI pipelines, flaky test quarantine, REST API testing, and cross-squad developer productivity.',
    emphasize: ['Playwright', 'TypeScript', 'Docker', 'Flaky Test Reduction'],
    reduceEmphasis: ['Legacy Selenium'],
    notes: 'Tailored around developer productivity and scaling shared test frameworks across distributed squads.',
    createdAt: iso(49),
    updatedAt: iso(48),
  };
  const atlWs = createJobWorkspace(jobs[1]);
  atlWs.technicalQuestions = atlWs.technicalQuestions.map((q) => ({ ...q, confidence: 'High', lastReviewed: iso(10) }));
  atlWs.companyResearch = {
    researchNotes: 'Distributed team culture; strong focus on developer productivity and shipping reliable cloud releases.',
    focusAreas: ['Playwright', 'TypeScript', 'Docker', 'CI/CD'],
    experiences: 'Completed HR, Technical 1, and Managerial rounds smoothly.',
    importantTopics: 'Scaling test automation across squads.',
  };
  atlWs.interviewNotes = [
    { id: 'demo-n1', company: 'Atlassian', role: 'SDET II', round: 'Managerial', questionsAsked: 'How do you scale automation across teams?\nTell me about a conflict with a developer.', answersGiven: 'Described shared framework + contribution model; used STAR for conflict story.', feedback: 'Strong communication; wanted more depth on performance testing.', lessons: 'Prepare a performance testing story.', createdAt: iso(12) },
  ];
  atlWs.followUpNotes = 'Review offer breakdown and confirm start date with recruiter.';
  jobs[1].interviewWorkspace = atlWs;

  jobs[8].jobDescription = 'Automation Architect for enterprise cloud APIs, Kubernetes test environments, security & performance testing.';
  jobs[8].resumeVersion = {
    id: 'demo-rv3',
    versionName: 'Salesforce_Automation_Architect_Resume',
    parentResumeId: 'demo-r2',
    parentResumeName: 'Playwright Automation Resume',
    fileName: null,
    fileType: null,
    fileSize: null,
    file: null,
    text: 'Automation Architect with deep expertise in multi-tenant API contract testing, Kubernetes ephemeral test environments, performance & security testing, and enterprise CI/CD governance.',
    emphasize: ['API Testing', 'Kubernetes', 'Security Testing', 'Performance Testing'],
    reduceEmphasis: ['UI-only manual regression'],
    notes: 'Emphasized enterprise cloud reliability, multi-tenant isolation, and API backward compatibility.',
    createdAt: iso(25),
    updatedAt: iso(24),
  };
  const sfWs = createJobWorkspace(jobs[8]);
  sfWs.companyResearch = {
    researchNotes: 'Enterprise SaaS platform; high bar for multi-tenant security and API backward compatibility.',
    focusAreas: ['API Testing', 'Kubernetes', 'Security Testing', 'Performance Testing'],
    experiences: '',
    importantTopics: 'Multi-tenant test isolation and contract testing.',
  };
  jobs[8].interviewWorkspace = sfWs;

  const interviews: Interview[] = [
    { id: 'demo-i1', jobId: 'demo-j1', company: 'Microsoft', role: 'Senior QA Engineer', round: 'Technical 1', date: day(2), time: '11:00', mode: 'Video', meetingLink: 'https://teams.microsoft.com/l/meetup-join/demo', status: 'Scheduled', outcome: 'Pending', notes: 'Focus: Playwright, API testing, framework design.' },
    { id: 'demo-i2', jobId: 'demo-j9', company: 'Salesforce', role: 'Automation Architect', round: 'HR', date: day(5), time: '15:30', mode: 'Phone', meetingLink: '', status: 'Scheduled', outcome: 'Pending', notes: '' },
    { id: 'demo-i3', jobId: 'demo-j1', company: 'Microsoft', role: 'Senior QA Engineer', round: 'HR', date: day(-9), time: '10:00', mode: 'Video', meetingLink: '', status: 'Completed', outcome: 'Passed', notes: 'Recruiter screen went well.' },
    { id: 'demo-i4', jobId: 'demo-j2', company: 'Atlassian', role: 'SDET II', round: 'Managerial', date: day(-12), time: '14:00', mode: 'Video', meetingLink: '', status: 'Completed', outcome: 'Offer', notes: 'Final round — verbal offer.' },
    { id: 'demo-i5', jobId: 'demo-j7', company: 'Uber', role: 'Senior SDET', round: 'Technical 2', date: day(-40), time: '12:00', mode: 'On-site', meetingLink: '', status: 'Completed', outcome: 'Failed', notes: '' },
  ];

  const tasks: Task[] = [
    { id: 'demo-t1', title: 'Follow up with Google recruiter', description: 'Applied 20 days ago, no response yet.', type: 'Recruiter Follow-Up', priority: 'High', dueDate: day(0), status: 'Open', jobId: 'demo-j4', completedAt: null },
    { id: 'demo-t2', title: 'Prepare Playwright system design answers', description: '', type: 'Preparation Task', priority: 'High', dueDate: day(1), status: 'Open', jobId: 'demo-j1', completedAt: null },
    { id: 'demo-t3', title: 'Send thank-you note to Atlassian', description: '', type: 'Follow-Up', priority: 'Medium', dueDate: day(-2), status: 'Open', jobId: 'demo-j2', completedAt: null },
    { id: 'demo-t4', title: 'Tailor resume for Shopify', description: '', type: 'Application Task', priority: 'Low', dueDate: day(6), status: 'Open', jobId: 'demo-j5', completedAt: null },
    { id: 'demo-t5', title: 'Update LinkedIn headline', description: '', type: 'Application Task', priority: 'Low', dueDate: day(-5), status: 'Done', jobId: null, completedAt: iso(5) },
  ];

  const activities: Activity[] = jobs
    .flatMap((j) => j.statusHistory.map((h) => ({ j, h })))
    .sort((a, b) => b.h.at.localeCompare(a.h.at))
    .slice(0, 40)
    .map(({ j, h }, i) => ({
      id: `demo-a${i}`,
      type: h.status === 'Wishlist' ? ('job' as const) : ('status' as const),
      message: h.status === 'Wishlist' ? `Saved ${j.role} at ${j.company}` : `${j.company} moved to ${h.status}`,
      at: h.at,
      jobId: j.id,
    }));

  return { jobs, resumes, interviews, tasks, activities };
}
