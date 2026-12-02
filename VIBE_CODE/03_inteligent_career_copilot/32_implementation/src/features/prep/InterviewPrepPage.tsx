import {
  ArrowRight, BookOpen, Brain, Briefcase, Building2, CalendarCheck, CheckCircle2, ChevronDown, ChevronUp, Code2, ExternalLink, FileText, Flame, FolderKanban,
  GitBranch, Loader2, MessageSquare, NotebookPen, Play, Plus, Save, Search, Sparkles, Star, Target, Trash2, Trophy, Video,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ai, isFallbackSuggested } from '@/lib/ai';
import { getProviderAdapter } from '@/lib/providers';
import { resolveJobResume } from '@/lib/resumeVersion';
import { go, goToResumeWorkspace, goToWorkspace } from '@/lib/router';
import {
  BEHAVIORAL_CATEGORIES, CONFIDENCE, DIFFICULTIES, TECH_CATEGORIES, type Confidence, type Difficulty, type InterviewNote, type Job, type Project, type Question,
} from '@/lib/types';
import { formatDate, relativeTime } from '@/lib/utils';
import { computeWorkspaceReadiness } from '@/lib/workspace';
import { useStore } from '@/store/useStore';
import { Badge, DifficultyBadge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Progress, Tabs } from '@/components/ui/misc';
import { MockInterviewPanel } from './MockInterviewPanel';

type WorkspaceTab = 'technical' | 'behavioral' | 'projects' | 'company' | 'mock' | 'notes';

function Ring({ value, size = 68, stroke = 6, color = '#10B981' }: { value: number; size?: number; stroke?: number; color?: string }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (Math.min(100, Math.max(0, value)) / 100) * circ;
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--foreground) / 0.1)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round" className="transition-all duration-500" />
      </svg>
      <span className="absolute text-xs font-semibold tabular-nums">{value}%</span>
    </div>
  );
}

const confPct = (q: Question) => (q.confidence === 'High' ? 90 : q.confidence === 'Medium' ? 65 : q.lastReviewed ? 30 : 10);
const confColor = (c: Confidence) => (c === 'High' ? '#10B981' : c === 'Medium' ? '#F59E0B' : '#EF4444');

export function InterviewPrepPage({ selectedJobId, onAddJob }: { selectedJobId: string | null; onAddJob: () => void }) {
  const {
    jobs, resumes, interviews, aiPreferences, updateAiPreferences, ensureWorkspace, addWorkspaceQuestion, updateWorkspaceQuestion, reviewWorkspaceQuestion, deleteWorkspaceQuestion,
    saveWorkspaceProject, deleteWorkspaceProject, updateWorkspaceCompanyResearch, saveWorkspaceNote, deleteWorkspaceNote, updateWorkspaceFollowUpNotes, toast,
  } = useStore();

  // Order jobs so Interview-stage and active-workspace jobs appear first
  const orderedJobs = useMemo(() => {
    const rank = (j: Job) => (j.status === 'Interview' ? 0 : j.interviewWorkspace ? 1 : j.status === 'Offer' ? 2 : 3);
    return [...jobs].sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
  }, [jobs]);

  const selectedJob = useMemo(() => {
    if (selectedJobId) return jobs.find((j) => j.id === selectedJobId) ?? null;
    return orderedJobs[0] ?? null;
  }, [jobs, orderedJobs, selectedJobId]);

  // Automatically create Interview Workspace if user opens a job's workspace
  useEffect(() => {
    if (selectedJob && !selectedJob.interviewWorkspace) {
      ensureWorkspace(selectedJob.id);
    }
  }, [selectedJob, ensureWorkspace]);

  const [tab, setTab] = useState<WorkspaceTab>('technical');
  const [qSearch, setQSearch] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [confFilter, setConfFilter] = useState<'All' | Confidence>('All');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showContext, setShowContext] = useState(false);

  // Dialogs
  const [qDialog, setQDialog] = useState<{ open: boolean; editing: Question | null }>({ open: false, editing: null });
  const [pDialog, setPDialog] = useState<{ open: boolean; editing: Project | null }>({ open: false, editing: null });
  const [nDialog, setNDialog] = useState<{ open: boolean; editing: InterviewNote | null }>({ open: false, editing: null });

  // Company Research + Follow-up notes local drafts synced to selectedJob
  const ws = selectedJob?.interviewWorkspace;
  const [crNotes, setCrNotes] = useState('');
  const [crFocus, setCrFocus] = useState('');
  const [crTopics, setCrTopics] = useState('');
  const [crExp, setCrExp] = useState('');
  const [followUp, setFollowUp] = useState('');

  useEffect(() => {
    setCrNotes(ws?.companyResearch.researchNotes ?? '');
    setCrFocus(ws?.companyResearch.focusAreas.join(', ') ?? '');
    setCrTopics(ws?.companyResearch.importantTopics ?? '');
    setCrExp(ws?.companyResearch.experiences ?? '');
    setFollowUp(ws?.followUpNotes ?? '');
    setExpanded(null);
    setCatFilter('All');
    setConfFilter('All');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJob?.id]);

  // Multi-provider Question Coach (Ollama default or Personal Gemini Key)
  const [aiOpen, setAiOpen] = useState(false);
  const [aiKind, setAiKind] = useState<'technical' | 'behavioral'>('technical');
  const [aiFocus, setAiFocus] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState<{ message: string; fallback: boolean } | null>(null);
  const activeAdapter = getProviderAdapter(aiPreferences.activeProvider);

  const jobInterviews = useMemo(
    () => (selectedJob ? interviews.filter((i) => i.jobId === selectedJob.id).sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`)) : []),
    [interviews, selectedJob],
  );
  const resolvedResume = useMemo(
    () => (selectedJob ? resolveJobResume(selectedJob, resumes) : null),
    [selectedJob, resumes],
  );
  const readiness = useMemo(() => computeWorkspaceReadiness(ws), [ws]);

  const currentQuestions = useMemo(() => {
    if (!ws || (tab !== 'technical' && tab !== 'behavioral')) return [];
    const list = tab === 'technical' ? ws.technicalQuestions : ws.behavioralQuestions;
    const term = qSearch.trim().toLowerCase();
    return list.filter((q) => {
      if (catFilter !== 'All' && q.category !== catFilter) return false;
      if (confFilter !== 'All' && q.confidence !== confFilter) return false;
      if (term && !`${q.question} ${q.answer} ${q.category} ${q.tags.join(' ')} ${q.notes}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [ws, tab, catFilter, confFilter, qSearch]);

  if (!selectedJob) {
    return (
      <div className="space-y-6 animate-fade-in">
        <EmptyState
          icon={<Briefcase className="h-6 w-6" />}
          title="No jobs saved yet"
          hint="Interview preparation is now job-specific. Save a job (or move one to Interview) to open its dedicated Interview Workspace."
          action={<Button variant="primary" onClick={onAddJob}><Plus className="h-4 w-4" /> Save your first job</Button>}
        />
      </div>
    );
  }

  async function generateAiQuestions() {
    if (!selectedJob) return;
    setAiBusy(true); setAiErr(null);
    try {
      const nextRound = jobInterviews.find((i) => i.status === 'Scheduled')?.round;
      const contextParts = [
        aiFocus.trim(),
        ws?.companyResearch.focusAreas.join(', '),
        selectedJob.resumeVersion?.emphasize.length ? `Resume skills: ${selectedJob.resumeVersion.emphasize.join(', ')}` : '',
        nextRound ? `Upcoming round: ${nextRound}` : '',
        selectedJob.jobDescription.slice(0, 350),
      ].filter(Boolean);
      const focusText = contextParts.join(' | ');
      const { result } = await ai.interviewQuestions({ role: selectedJob.role, company: selectedJob.company, focus: focusText, count: 5, kind: aiKind });
      for (const g of result.questions) {
        addWorkspaceQuestion(selectedJob.id, {
          kind: aiKind,
          category: g.category || (aiKind === 'technical' ? 'Automation Frameworks' : 'Leadership'),
          question: g.question,
          answer: g.answer,
          difficulty: g.difficulty,
          tags: g.tags,
        });
      }
      toast(`Added ${result.questions.length} ${aiKind} questions to ${selectedJob.company}`);
      setTab(aiKind);
      setAiOpen(false);
    } catch (e) {
      setAiErr({
        message: e instanceof Error ? e.message : 'Could not generate questions.',
        fallback: isFallbackSuggested(e),
      });
    } finally {
      setAiBusy(false);
    }
  }

  function saveCompanyResearch() {
    if (!selectedJob) return;
    updateWorkspaceCompanyResearch(selectedJob.id, {
      researchNotes: crNotes,
      focusAreas: crFocus.split(',').map((s) => s.trim()).filter(Boolean),
      importantTopics: crTopics,
      experiences: crExp,
    });
    toast(`Company notes saved for ${selectedJob.company}`);
  }

  function saveFollowUp() {
    if (!selectedJob) return;
    updateWorkspaceFollowUpNotes(selectedJob.id, followUp);
    toast('Follow-up notes saved');
  }

  const categories = tab === 'technical' ? TECH_CATEGORIES : BEHAVIORAL_CATEGORIES;
  const readinessMessage = readiness.overallPct >= 75 ? "You're on track!" : readiness.overallPct >= 40 ? 'Building momentum!' : 'Start practicing!';

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Top Job-Contextualized Header (styled after 30_design/interview-prep.png) */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg shadow-primary/30">
              <Target className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {selectedJob.company} <span className="gradient-text">Interview Workspace</span>
                </h1>
                <StatusBadge status={selectedJob.status} />
              </div>
              <p className="text-sm text-muted">{selectedJob.role}{selectedJob.location ? ` · ${selectedJob.location}` : ''}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            className="w-auto min-w-[230px]"
            aria-label="Switch job interview workspace"
            value={selectedJob.id}
            onChange={(e) => goToWorkspace(e.target.value)}
          >
            {orderedJobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.company} — {j.role} ({j.status})
              </option>
            ))}
          </Select>

          <div className="hidden items-center gap-2.5 rounded-2xl border border-primary/30 bg-gradient-to-r from-indigo-600/30 via-primary/25 to-violet-600/30 px-4 py-2 xl:flex">
            <Trophy className="h-5 w-5 text-warning" />
            <div className="leading-tight">
              <p className="text-xs font-semibold">{readinessMessage}</p>
              <p className="text-[11px] text-muted">{readiness.overallPct}% ready for {selectedJob.company}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Job Overview Strip (Company, Role, Resume Used/Version, LinkedIn URL, Interview Rounds, Review JD & Resume) */}
      <Card>
        <CardBody className="space-y-3 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5">
                {resolvedResume?.isCustomVersion ? <GitBranch className="h-3.5 w-3.5 text-primary" /> : <FileText className="h-3.5 w-3.5 text-primary" />}
                <span className="text-muted">Resume:</span>
                <button
                  type="button"
                  onClick={() => goToResumeWorkspace(selectedJob.id)}
                  className="font-medium text-foreground hover:text-primary hover:underline"
                  title="Open Job Resume Workspace"
                >
                  {resolvedResume && resolvedResume.displayName !== 'No resume' ? resolvedResume.displayName : 'Not assigned'}
                </button>
                {resolvedResume?.isCustomVersion && <Badge tone="primary">Tailored</Badge>}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarCheck className="h-3.5 w-3.5 text-violet-400" />
                <span className="text-muted">Rounds:</span>
                {jobInterviews.length === 0 ? (
                  <button className="text-primary hover:underline" onClick={() => go('interviews')}>Schedule round</button>
                ) : (
                  <span className="flex flex-wrap gap-1">
                    {jobInterviews.map((iv) => (
                      <Badge key={iv.id} tone={iv.status === 'Completed' ? 'success' : 'violet'}>{iv.round}</Badge>
                    ))}
                  </span>
                )}
              </span>
              {selectedJob.notes && (
                <span className="max-w-md truncate text-muted" title={selectedJob.notes}>
                  <strong className="text-foreground">Notes:</strong> {selectedJob.notes}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(selectedJob.jobDescription || selectedJob.resumeVersion) && (
                <Button size="sm" variant="ghost" onClick={() => setShowContext((v) => !v)}>
                  {showContext ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />} Review JD &amp; Resume
                </Button>
              )}
              {selectedJob.url && (
                <Button size="sm" variant="secondary" onClick={() => window.open(selectedJob.url, '_blank', 'noopener,noreferrer')}>
                  <ExternalLink className="h-3.5 w-3.5" /> Open LinkedIn Job
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => { setAiErr(null); setAiFocus(ws?.companyResearch.focusAreas.join(', ') ?? ''); setAiOpen(true); }}>
                <Sparkles className="h-3.5 w-3.5 text-primary" /> AI Questions ({activeAdapter.label})
              </Button>
            </div>
          </div>

          {showContext && (
            <div className="grid gap-4 border-t border-border pt-3 text-xs md:grid-cols-2 animate-fade-in">
              <div className="space-y-1.5">
                <p className="font-semibold text-foreground">Job Description</p>
                <p className="whitespace-pre-wrap leading-relaxed text-muted">
                  {selectedJob.jobDescription || 'No job description saved yet. Add it from the Jobs page.'}
                </p>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-foreground">Resume Used &amp; Tailoring Notes</p>
                  <button type="button" onClick={() => goToResumeWorkspace(selectedJob.id)} className="text-primary hover:underline">
                    Open Resume Workspace
                  </button>
                </div>
                {selectedJob.resumeVersion ? (
                  <div className="space-y-2">
                    <p className="text-muted">
                      <strong className="text-foreground">{selectedJob.resumeVersion.versionName}</strong>
                      {selectedJob.resumeVersion.parentResumeName ? ` (from ${selectedJob.resumeVersion.parentResumeName})` : ''}
                    </p>
                    {(selectedJob.resumeVersion.emphasize.length > 0 || selectedJob.resumeVersion.reduceEmphasis.length > 0) && (
                      <div className="flex flex-wrap gap-1">
                        {selectedJob.resumeVersion.emphasize.map((t) => <Badge key={`em-${t}`} tone="success">+ {t}</Badge>)}
                        {selectedJob.resumeVersion.reduceEmphasis.map((t) => <Badge key={`re-${t}`} tone="warning">− {t}</Badge>)}
                      </div>
                    )}
                    {selectedJob.resumeVersion.notes && <p className="whitespace-pre-wrap leading-relaxed text-muted">{selectedJob.resumeVersion.notes}</p>}
                  </div>
                ) : (
                  <p className="text-muted">Using master resume: <strong className="text-foreground">{resolvedResume?.displayName ?? 'Not assigned'}</strong>.</p>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Overall Readiness Banner (matching 30_design/interview-prep.png) */}
      <Card>
        <CardBody className="grid gap-5 py-4 lg:grid-cols-12 lg:items-center">
          <div className="flex items-center gap-4 lg:col-span-5">
            <Ring value={readiness.overallPct} size={70} stroke={6} color="#10B981" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold">Overall Readiness</p>
                <span className="text-xs text-success">{readiness.practicedQuestions}/{readiness.totalQuestions} practiced</span>
              </div>
              <Progress value={readiness.overallPct} tone="primary" />
              <p className="text-[11px] text-muted">Scoped to {selectedJob.company} · {selectedJob.role}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <div className="flex items-center gap-3 rounded-xl border border-border bg-elevated/50 px-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"><Code2 className="h-4 w-4" /></span>
              <div><p className="text-base font-semibold tabular-nums">{readiness.totalQuestions}</p><p className="text-[11px] text-muted">Total Questions</p></div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-border bg-elevated/50 px-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success/15 text-success"><CheckCircle2 className="h-4 w-4" /></span>
              <div><p className="text-base font-semibold tabular-nums">{readiness.practicedQuestions}</p><p className="text-[11px] text-muted">Practiced</p></div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-border bg-elevated/50 px-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning"><Star className="h-4 w-4" /></span>
              <div><p className="text-base font-semibold tabular-nums">{readiness.confidencePct}%</p><p className="text-[11px] text-muted">High Confidence</p></div>
            </div>
            <div className="flex items-center gap-3 rounded-xl border border-border bg-elevated/50 px-3 py-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400"><Flame className="h-4 w-4" /></span>
              <div><p className="text-base font-semibold tabular-nums">{readiness.mockCount}</p><p className="text-[11px] text-muted">Mock Sessions</p></div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Workspace Tabs */}
      <Tabs
        value={tab}
        onChange={(v) => { setTab(v); setCatFilter('All'); setConfFilter('All'); }}
        items={[
          { id: 'technical', label: 'Technical Questions', icon: <Brain className="h-4 w-4" />, count: ws?.technicalQuestions.length ?? 0 },
          { id: 'behavioral', label: 'Behavioral Questions', icon: <MessageSquare className="h-4 w-4" />, count: ws?.behavioralQuestions.length ?? 0 },
          { id: 'projects', label: 'Project Experience', icon: <FolderKanban className="h-4 w-4" />, count: ws?.projects.length ?? 0 },
          { id: 'company', label: 'Company Notes', icon: <Building2 className="h-4 w-4" /> },
          { id: 'mock', label: 'Mock Interview', icon: <Play className="h-4 w-4" />, count: ws?.mockSessions.length ?? 0 },
          { id: 'notes', label: 'Interview Notes', icon: <NotebookPen className="h-4 w-4" />, count: ws?.interviewNotes.length ?? 0 },
        ]}
      />

      {/* Technical & Behavioral Question Lists + Right-side Mock Launch & Learning Progress (matching interview-prep.png) */}
      {(tab === 'technical' || tab === 'behavioral') && (
        <div className="grid gap-6 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input value={qSearch} onChange={(e) => setQSearch(e.target.value)} placeholder="Search questions, tags, notes…" aria-label="Search workspace questions"
                  className="h-10 w-full rounded-xl border border-border bg-elevated/60 pl-9 pr-3 text-sm focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <Select className="w-auto min-w-[10.5rem]" aria-label="Filter category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
                <option value="All">All categories</option>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </Select>
              <Select className="w-auto min-w-[9rem]" aria-label="Filter confidence" value={confFilter} onChange={(e) => setConfFilter(e.target.value as 'All' | Confidence)}>
                <option value="All">All confidence</option>
                {CONFIDENCE.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
              <Button variant="primary" size="sm" className="ml-auto" onClick={() => setQDialog({ open: true, editing: null })}>
                <Plus className="h-4 w-4" /> Add Question
              </Button>
            </div>

            {currentQuestions.length === 0 ? (
              <EmptyState
                icon={<BookOpen className="h-6 w-6" />}
                title="No questions in this view"
                hint={`Add ${tab} questions specific to ${selectedJob.company} — ${selectedJob.role}.`}
                action={<Button variant="primary" onClick={() => setQDialog({ open: true, editing: null })}><Plus className="h-4 w-4" /> Add Question</Button>}
              />
            ) : (
              <Card className="divide-y divide-border overflow-hidden">
                {currentQuestions.map((q) => {
                  const isOpen = expanded === q.id;
                  return (
                    <div key={q.id}>
                      <div className="flex cursor-pointer items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-foreground/[0.02]" onClick={() => setExpanded(isOpen ? null : q.id)}>
                        <div className="min-w-0 flex-1 space-y-2">
                          <p className="text-sm font-medium leading-snug">{q.question}</p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <DifficultyBadge level={q.difficulty} />
                            <Badge tone="primary">{q.category}</Badge>
                            {q.tags.map((t) => <span key={t} className="rounded bg-foreground/5 px-1.5 py-0.5 text-[10px] text-muted">#{t}</span>)}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <div className="hidden items-center gap-2.5 sm:flex">
                            <Ring value={confPct(q)} size={46} stroke={4.5} color={confColor(q.confidence)} />
                            <div className="w-24 text-left leading-tight">
                              <p className="text-xs font-medium">{q.confidence}</p>
                              <p className="text-[10px] text-muted">{q.lastReviewed ? `Last: ${relativeTime(q.lastReviewed)}` : 'Not reviewed'}</p>
                            </div>
                          </div>
                          <span className="text-muted">{isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}</span>
                        </div>
                      </div>

                      {isOpen && (
                        <div className="space-y-4 border-t border-border bg-elevated/35 px-5 py-4 animate-fade-in">
                          <div>
                            <p className="mb-1 text-xs font-semibold text-primary">Reference Answer</p>
                            <p className="whitespace-pre-wrap text-sm leading-relaxed">{q.answer || 'No answer added yet.'}</p>
                          </div>
                          {q.notes && (
                            <div>
                              <p className="mb-1 text-xs font-semibold text-muted">Personal Notes</p>
                              <p className="whitespace-pre-wrap text-xs text-muted">{q.notes}</p>
                            </div>
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs text-muted">Rate confidence:</span>
                              {CONFIDENCE.map((c) => (
                                <Button key={c} size="sm" variant={q.confidence === c ? 'primary' : 'secondary'} onClick={() => { reviewWorkspaceQuestion(selectedJob.id, q.kind, q.id, c); toast(`Marked ${c} confidence`); }}>
                                  {c}
                                </Button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <Button size="sm" variant="ghost" onClick={() => setQDialog({ open: true, editing: q })}>Edit</Button>
                              <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => { deleteWorkspaceQuestion(selectedJob.id, q.kind, q.id); toast('Question removed'); }} aria-label="Delete question">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </Card>
            )}
          </div>

          {/* Right sidebar widgets matching 30_design/interview-prep.png */}
          <div className="space-y-5">
            <Card className="overflow-hidden border-primary/25 bg-gradient-to-br from-indigo-500/15 via-card to-violet-500/10">
              <CardHeader
                title={<span className="inline-flex items-center gap-2"><Video className="h-4 w-4 text-primary" /> Mock Interview</span>}
                action={<Button size="sm" variant="primary" onClick={() => setTab('mock')}>Start <ArrowRight className="h-3.5 w-3.5" /></Button>}
              />
              <CardBody className="space-y-3 pt-3">
                <p className="text-sm font-medium">Ready to practice for {selectedJob.company}?</p>
                <p className="text-xs leading-relaxed text-muted">
                  Run a job-specific mock interview drawn from your {selectedJob.role} technical and behavioral questions, reveal reference answers, and track confidence.
                </p>
                <Button variant="primary" className="w-full" onClick={() => setTab('mock')}>
                  <Play className="h-4 w-4" /> Start Mock Interview
                </Button>
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Your Learning Progress" subtitle={`Readiness for ${selectedJob.company}`} />
              <CardBody className="space-y-4 pt-3">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs"><span className="text-muted">Technical Topics</span><span className="font-semibold tabular-nums">{readiness.technicalPct}%</span></div>
                  <Progress value={readiness.technicalPct} tone="primary" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs"><span className="text-muted">Behavioral Prep</span><span className="font-semibold tabular-nums">{readiness.behavioralPct}%</span></div>
                  <Progress value={readiness.behavioralPct} tone="warning" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs"><span className="text-muted">Company Research</span><span className="font-semibold tabular-nums">{readiness.companyResearchPct}%</span></div>
                  <Progress value={readiness.companyResearchPct} tone="success" />
                </div>
              </CardBody>
            </Card>
          </div>
        </div>
      )}

      {/* Project Experience (Job-Specific) */}
      {tab === 'projects' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted">STAR project stories tailored to highlight for <strong>{selectedJob.company} — {selectedJob.role}</strong>.</p>
            <Button variant="primary" size="sm" onClick={() => setPDialog({ open: true, editing: null })}><Plus className="h-4 w-4" /> Add Project Story</Button>
          </div>
          {(ws?.projects.length ?? 0) === 0 ? (
            <EmptyState icon={<FolderKanban className="h-6 w-6" />} title="No project stories added for this job" hint="Capture the 2–3 most relevant projects (challenges, impact, technologies) you plan to pitch in this interview."
              action={<Button variant="primary" onClick={() => setPDialog({ open: true, editing: null })}><Plus className="h-4 w-4" /> Add Project Story</Button>} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {ws!.projects.map((p) => (
                <Card key={p.id}>
                  <CardBody className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold">{p.name}</h3>
                        {p.domain && <Badge tone="primary" className="mt-1">{p.domain}</Badge>}
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setPDialog({ open: true, editing: p })}>Edit</Button>
                        <Button size="sm" variant="ghost" className="text-danger" onClick={() => { deleteWorkspaceProject(selectedJob.id, p.id); toast('Project removed'); }} aria-label="Delete project"><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </div>
                    {p.technologies && <p className="text-xs text-muted"><strong className="text-foreground">Tech:</strong> {p.technologies}</p>}
                    {p.responsibilities && <p className="text-xs leading-relaxed"><strong className="text-muted">Responsibilities:</strong> {p.responsibilities}</p>}
                    {p.challenges && <p className="text-xs leading-relaxed"><strong className="text-muted">Challenges:</strong> {p.challenges}</p>}
                    {p.achievements && <p className="text-xs leading-relaxed"><strong className="text-success">Achievements:</strong> {p.achievements}</p>}
                    {p.questionsAsked && <p className="text-xs leading-relaxed"><strong className="text-muted">Questions asked:</strong> {p.questionsAsked}</p>}
                    {p.lessonsLearned && <p className="text-xs leading-relaxed"><strong className="text-muted">Lessons:</strong> {p.lessonsLearned}</p>}
                  </CardBody>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Company Notes / Research (Job-Specific) */}
      {tab === 'company' && (
        <Card>
          <CardHeader
            title={`Company Research — ${selectedJob.company}`}
            subtitle={`Tailored focus areas, product context, and loop insights for ${selectedJob.role}`}
            action={<Button variant="primary" size="sm" onClick={saveCompanyResearch}><Save className="h-4 w-4" /> Save Company Notes</Button>}
          />
          <CardBody className="grid gap-4 md:grid-cols-2">
            <Field label="Focus Areas (comma-separated)" className="md:col-span-2" hint="e.g. Playwright, API Testing, System Design, Leadership">
              {(id) => <Input id={id} value={crFocus} onChange={(e) => setCrFocus(e.target.value)} placeholder="Playwright, API Testing, Automation Architecture" />}
            </Field>
            {crFocus.trim() && (
              <div className="flex flex-wrap gap-1.5 md:col-span-2">
                {crFocus.split(',').map((s) => s.trim()).filter(Boolean).map((tag) => <Badge key={tag} tone="violet">{tag}</Badge>)}
              </div>
            )}
            <Field label="Research Notes" className="md:col-span-2">
              {(id) => <Textarea id={id} rows={4} value={crNotes} onChange={(e) => setCrNotes(e.target.value)} placeholder="Product lines, engineering values, recent announcements, team mission…" />}
            </Field>
            <Field label="Important Topics">
              {(id) => <Textarea id={id} rows={3} value={crTopics} onChange={(e) => setCrTopics(e.target.value)} placeholder="Key architecture, testing, or domain topics to revise…" />}
            </Field>
            <Field label="Interview Experiences & Loop Info">
              {(id) => <Textarea id={id} rows={3} value={crExp} onChange={(e) => setCrExp(e.target.value)} placeholder="Known interview format, interviewers, Glassdoor/peer notes…" />}
            </Field>
          </CardBody>
        </Card>
      )}

      {/* Mock Interview (Job-Specific) */}
      {tab === 'mock' && <MockInterviewPanel key={selectedJob.id} job={selectedJob} />}

      {/* Interview Notes & Follow-Up Notes (Job-Specific Execution) */}
      {tab === 'notes' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Interview Round Notes ({ws?.interviewNotes.length ?? 0})</h3>
              <Button variant="primary" size="sm" onClick={() => setNDialog({ open: true, editing: null })}><Plus className="h-4 w-4" /> Log Round Notes</Button>
            </div>
            {(ws?.interviewNotes.length ?? 0) === 0 ? (
              <EmptyState icon={<NotebookPen className="h-6 w-6" />} title="No round notes logged yet" hint={`After each round at ${selectedJob.company}, record questions asked, your answers, feedback, and lessons.`}
                action={<Button variant="primary" onClick={() => setNDialog({ open: true, editing: null })}><Plus className="h-4 w-4" /> Log Round Notes</Button>} />
            ) : (
              <div className="space-y-3">
                {ws!.interviewNotes.map((n) => (
                  <Card key={n.id}>
                    <CardBody className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold">{n.round || 'Interview Round'} · {n.company}</p>
                          <p className="text-xs text-muted">{formatDate(n.createdAt)}</p>
                        </div>
                        <div className="flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setNDialog({ open: true, editing: n })}>Edit</Button>
                          <Button size="sm" variant="ghost" className="text-danger" onClick={() => { deleteWorkspaceNote(selectedJob.id, n.id); toast('Note deleted'); }} aria-label="Delete note"><Trash2 className="h-3.5 w-3.5" /></Button>
                        </div>
                      </div>
                      {n.questionsAsked && <p className="whitespace-pre-wrap text-xs"><strong className="text-muted">Questions asked:</strong>{'\n'}{n.questionsAsked}</p>}
                      {n.answersGiven && <p className="whitespace-pre-wrap text-xs"><strong className="text-muted">Answers given:</strong> {n.answersGiven}</p>}
                      {n.feedback && <p className="whitespace-pre-wrap text-xs"><strong className="text-primary">Feedback:</strong> {n.feedback}</p>}
                      {n.lessons && <p className="whitespace-pre-wrap text-xs"><strong className="text-success">Lessons learned:</strong> {n.lessons}</p>}
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </div>

          <Card>
            <CardHeader title="Follow-Up Notes" subtitle={`Next steps & recruiter follow-ups for ${selectedJob.company}`} />
            <CardBody className="space-y-3 pt-3">
              <Textarea rows={8} value={followUp} onChange={(e) => setFollowUp(e.target.value)} placeholder="Thank-you note items, recruiter check-in dates, compensation questions, references…" />
              <Button variant="primary" size="sm" onClick={saveFollowUp}><Save className="h-4 w-4" /> Save Follow-Up Notes</Button>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Modals */}
      <QuestionModal
        open={qDialog.open}
        editing={qDialog.editing}
        defaultKind={tab === 'behavioral' ? 'behavioral' : 'technical'}
        onClose={() => setQDialog({ open: false, editing: null })}
        onSave={(data) => {
          if (qDialog.editing) {
            updateWorkspaceQuestion(selectedJob.id, qDialog.editing.kind, qDialog.editing.id, data);
            toast('Question updated');
          } else {
            addWorkspaceQuestion(selectedJob.id, data);
            toast('Question added to workspace');
          }
          setQDialog({ open: false, editing: null });
        }}
      />

      <ProjectModal
        open={pDialog.open}
        editing={pDialog.editing}
        onClose={() => setPDialog({ open: false, editing: null })}
        onSave={(p) => { saveWorkspaceProject(selectedJob.id, p); toast('Project saved to workspace'); setPDialog({ open: false, editing: null }); }}
      />

      <NoteModal
        open={nDialog.open}
        editing={nDialog.editing}
        company={selectedJob.company}
        role={selectedJob.role}
        onClose={() => setNDialog({ open: false, editing: null })}
        onSave={(n) => { saveWorkspaceNote(selectedJob.id, n); toast('Interview round note saved'); setNDialog({ open: false, editing: null }); }}
      />

      <Dialog
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title={`AI Question Coach — ${selectedJob.company}`}
        description={`Generates role-specific questions for ${selectedJob.role} and saves them directly into this job's Interview Workspace.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAiOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={generateAiQuestions} disabled={aiBusy}>
              {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} Generate 5 Questions
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Question Type">
            {(id) => (
              <Select id={id} value={aiKind} onChange={(e) => setAiKind(e.target.value as 'technical' | 'behavioral')}>
                <option value="technical">Technical Questions</option>
                <option value="behavioral">Behavioral Questions</option>
              </Select>
            )}
          </Field>
          <Field label="Focus Areas (optional)" hint="Defaults to this job's focus areas / job description.">
            {(id) => <Input id={id} value={aiFocus} onChange={(e) => setAiFocus(e.target.value)} placeholder="Playwright, API Testing, System Design" />}
          </Field>
        </div>
        {aiErr && (
          <div className="mt-3 space-y-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger" role="alert">
            <p>{aiErr.message}</p>
            {aiErr.fallback && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => { setAiOpen(false); go('settings'); }}>
                  Configure Provider
                </Button>
                {aiPreferences.activeProvider !== 'ollama' && (
                  <Button size="sm" variant="secondary" onClick={() => { void updateAiPreferences({ activeProvider: 'ollama' }); toast('Switched to local Ollama', 'info'); }}>
                    Switch back to Ollama
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}

/* ---------------- Sub-modals ---------------- */

function QuestionModal({ open, editing, defaultKind, onClose, onSave }: { open: boolean; editing: Question | null; defaultKind: Question['kind']; onClose: () => void; onSave: (q: Partial<Question> & { question: string; kind: Question['kind']; category: string }) => void }) {
  const [kind, setKind] = useState<Question['kind']>(defaultKind);
  const [category, setCategory] = useState<string>(TECH_CATEGORIES[0]);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [confidence, setConfidence] = useState<Confidence>('Low');
  const [tags, setTags] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    const k = editing?.kind ?? defaultKind;
    setKind(k);
    setCategory(editing?.category ?? (k === 'technical' ? TECH_CATEGORIES[0] : BEHAVIORAL_CATEGORIES[0]));
    setQuestion(editing?.question ?? '');
    setAnswer(editing?.answer ?? '');
    setDifficulty(editing?.difficulty ?? 'Medium');
    setConfidence(editing?.confidence ?? 'Low');
    setTags(editing?.tags.join(', ') ?? '');
    setNotes(editing?.notes ?? '');
  }, [open, editing, defaultKind]);

  const cats = kind === 'technical' ? TECH_CATEGORIES : BEHAVIORAL_CATEGORIES;
  return (
    <Dialog open={open} onClose={onClose} title={editing ? 'Edit question' : 'Add interview question'} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={() => { if (!question.trim()) return; onSave({ kind, category, question, answer, difficulty, confidence, notes, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) }); }}>Save</Button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type">{(id) => <Select id={id} value={kind} onChange={(e) => { const k = e.target.value as Question['kind']; setKind(k); setCategory(k === 'technical' ? TECH_CATEGORIES[0] : BEHAVIORAL_CATEGORIES[0]); }}><option value="technical">Technical</option><option value="behavioral">Behavioral</option></Select>}</Field>
        <Field label="Category">{(id) => <Select id={id} value={category} onChange={(e) => setCategory(e.target.value)}>{cats.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        <Field label="Difficulty">{(id) => <Select id={id} value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>{DIFFICULTIES.map((d) => <option key={d}>{d}</option>)}</Select>}</Field>
        <Field label="Confidence">{(id) => <Select id={id} value={confidence} onChange={(e) => setConfidence(e.target.value as Confidence)}>{CONFIDENCE.map((c) => <option key={c}>{c}</option>)}</Select>}</Field>
        <Field label="Question *" className="sm:col-span-2">{(id) => <Textarea id={id} rows={2} value={question} onChange={(e) => setQuestion(e.target.value)} />}</Field>
        <Field label="Reference Answer" className="sm:col-span-2">{(id) => <Textarea id={id} rows={4} value={answer} onChange={(e) => setAnswer(e.target.value)} />}</Field>
        <Field label="Tags (comma-separated)" className="sm:col-span-2">{(id) => <Input id={id} value={tags} onChange={(e) => setTags(e.target.value)} placeholder="playwright, flaky, ci" />}</Field>
        <Field label="Personal notes" className="sm:col-span-2">{(id) => <Textarea id={id} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

function ProjectModal({ open, editing, onClose, onSave }: { open: boolean; editing: Project | null; onClose: () => void; onSave: (p: Partial<Project> & { name: string }) => void }) {
  const [f, setF] = useState({ name: '', domain: '', responsibilities: '', challenges: '', achievements: '', technologies: '', questionsAsked: '', lessonsLearned: '' });
  useEffect(() => {
    if (open) setF({ name: editing?.name ?? '', domain: editing?.domain ?? '', responsibilities: editing?.responsibilities ?? '', challenges: editing?.challenges ?? '', achievements: editing?.achievements ?? '', technologies: editing?.technologies ?? '', questionsAsked: editing?.questionsAsked ?? '', lessonsLearned: editing?.lessonsLearned ?? '' });
  }, [open, editing]);
  return (
    <Dialog open={open} onClose={onClose} size="lg" title={editing ? 'Edit project story' : 'Add project story'} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={() => { if (!f.name.trim()) return; onSave({ ...f, id: editing?.id }); }}>Save</Button>
    </>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Project Name *">{(id) => <Input id={id} value={f.name} onChange={(e) => setF((p) => ({ ...p, name: e.target.value }))} placeholder="RCA Agent" />}</Field>
        <Field label="Domain">{(id) => <Input id={id} value={f.domain} onChange={(e) => setF((p) => ({ ...p, domain: e.target.value }))} placeholder="Healthcare / AI / FinTech" />}</Field>
        <Field label="Technologies" className="sm:col-span-2">{(id) => <Input id={id} value={f.technologies} onChange={(e) => setF((p) => ({ ...p, technologies: e.target.value }))} placeholder="Playwright, TypeScript, Docker, CI/CD" />}</Field>
        <Field label="Responsibilities" className="sm:col-span-2">{(id) => <Textarea id={id} rows={2} value={f.responsibilities} onChange={(e) => setF((p) => ({ ...p, responsibilities: e.target.value }))} />}</Field>
        <Field label="Challenges">{(id) => <Textarea id={id} rows={2} value={f.challenges} onChange={(e) => setF((p) => ({ ...p, challenges: e.target.value }))} />}</Field>
        <Field label="Achievements">{(id) => <Textarea id={id} rows={2} value={f.achievements} onChange={(e) => setF((p) => ({ ...p, achievements: e.target.value }))} />}</Field>
        <Field label="Questions Asked">{(id) => <Textarea id={id} rows={2} value={f.questionsAsked} onChange={(e) => setF((p) => ({ ...p, questionsAsked: e.target.value }))} />}</Field>
        <Field label="Lessons Learned">{(id) => <Textarea id={id} rows={2} value={f.lessonsLearned} onChange={(e) => setF((p) => ({ ...p, lessonsLearned: e.target.value }))} />}</Field>
      </div>
    </Dialog>
  );
}

function NoteModal({ open, editing, company, role, onClose, onSave }: { open: boolean; editing: InterviewNote | null; company: string; role: string; onClose: () => void; onSave: (n: Partial<InterviewNote>) => void }) {
  const [f, setF] = useState({ round: '', questionsAsked: '', answersGiven: '', feedback: '', lessons: '' });
  useEffect(() => {
    if (open) setF({ round: editing?.round ?? 'Technical 1', questionsAsked: editing?.questionsAsked ?? '', answersGiven: editing?.answersGiven ?? '', feedback: editing?.feedback ?? '', lessons: editing?.lessons ?? '' });
  }, [open, editing]);
  return (
    <Dialog open={open} onClose={onClose} size="lg" title={editing ? 'Edit round notes' : `Log interview notes — ${company}`} description={role} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={() => onSave({ ...f, id: editing?.id, company, role, createdAt: editing?.createdAt })}>Save</Button>
    </>}>
      <div className="space-y-4">
        <Field label="Interview Round">{(id) => <Input id={id} value={f.round} onChange={(e) => setF((p) => ({ ...p, round: e.target.value }))} placeholder="HR / Technical 1 / Technical 2 / Managerial" />}</Field>
        <Field label="Questions Asked">{(id) => <Textarea id={id} rows={3} value={f.questionsAsked} onChange={(e) => setF((p) => ({ ...p, questionsAsked: e.target.value }))} />}</Field>
        <Field label="Answers Given">{(id) => <Textarea id={id} rows={2} value={f.answersGiven} onChange={(e) => setF((p) => ({ ...p, answersGiven: e.target.value }))} />}</Field>
        <Field label="Feedback Received">{(id) => <Textarea id={id} rows={2} value={f.feedback} onChange={(e) => setF((p) => ({ ...p, feedback: e.target.value }))} />}</Field>
        <Field label="Lessons Learned">{(id) => <Textarea id={id} rows={2} value={f.lessons} onChange={(e) => setF((p) => ({ ...p, lessons: e.target.value }))} />}</Field>
      </div>
    </Dialog>
  );
}
