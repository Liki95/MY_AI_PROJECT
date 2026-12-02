import { CheckCircle2, Eye, Play, RotateCcw, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { CONFIDENCE, type Confidence, type Job, type Question } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge, ConfidenceBadge, DifficultyBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState } from '@/components/ui/card';
import { Field, Select, Textarea } from '@/components/ui/form';
import { Progress } from '@/components/ui/misc';

export function MockInterviewPanel({ job }: { job: Job }) {
  const { reviewWorkspaceQuestion, updateWorkspaceQuestion, addWorkspaceMock, toast } = useStore();
  const ws = job.interviewWorkspace;
  const tech = ws?.technicalQuestions ?? [];
  const beh = ws?.behavioralQuestions ?? [];
  const all = [...tech, ...beh];
  const mocks = ws?.mockSessions ?? [];

  const [category, setCategory] = useState<string>('All Questions');
  const [count, setCount] = useState<number>(5);

  const [deck, setDeck] = useState<Question[]>([]);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [draftAnswer, setDraftAnswer] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [results, setResults] = useState<{ questionId: string; confidence: Confidence }[]>([]);
  const [finished, setFinished] = useState(false);

  const categories = [...new Set(all.map((q) => q.category))].sort();

  function poolFor(cat: string) {
    if (cat === 'All Questions') return all;
    if (cat === 'Technical Questions') return tech;
    if (cat === 'Behavioral Questions') return beh;
    return all.filter((q) => q.category === cat);
  }

  function start() {
    const pool = poolFor(category);
    if (!pool.length) {
      toast('Add questions to this job workspace before starting a mock interview.', 'error');
      return;
    }
    const score = (q: Question) => (q.confidence === 'Low' ? 0 : q.confidence === 'Medium' ? 1 : 2) + (q.lastReviewed ? 0.5 : 0) + Math.random() * 0.4;
    const picked = [...pool].sort((a, b) => score(a) - score(b)).slice(0, Math.min(count, pool.length));
    setDeck(picked);
    setIdx(0);
    setRevealed(false);
    setDraftAnswer('');
    setNoteDraft(picked[0]?.notes ?? '');
    setResults([]);
    setFinished(false);
  }

  function rate(conf: Confidence) {
    const cur = deck[idx];
    if (!cur) return;
    reviewWorkspaceQuestion(job.id, cur.kind, cur.id, conf);
    if (noteDraft !== cur.notes) updateWorkspaceQuestion(job.id, cur.kind, cur.id, { notes: noteDraft });
    const nextResults = [...results, { questionId: cur.id, confidence: conf }];
    setResults(nextResults);
    if (idx + 1 >= deck.length) {
      const high = nextResults.filter((r) => r.confidence === 'High').length;
      addWorkspaceMock(job.id, { category, date: new Date().toISOString(), total: deck.length, highConfidence: high, results: nextResults });
      setFinished(true);
      toast(`Mock interview saved for ${job.company}`);
    } else {
      const next = deck[idx + 1];
      setIdx(idx + 1);
      setRevealed(false);
      setDraftAnswer('');
      setNoteDraft(next.notes);
    }
  }

  const active = deck.length > 0 && !finished;
  const current = deck[idx];

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {!active && !finished && (
          <Card>
            <CardHeader
              title={`Mock Interview — ${job.company}`}
              subtitle={`Practices questions from your ${job.role} workspace. Prioritizes lower-confidence items first.`}
            />
            <CardBody className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Question Set">
                  {(id) => (
                    <Select id={id} value={category} onChange={(e) => setCategory(e.target.value)}>
                      <option value="All Questions">All Workspace Questions ({all.length})</option>
                      <option value="Technical Questions">Technical Questions ({tech.length})</option>
                      <option value="Behavioral Questions">Behavioral Questions ({beh.length})</option>
                      {categories.length > 0 && (
                        <optgroup label="By Category">
                          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                        </optgroup>
                      )}
                    </Select>
                  )}
                </Field>
                <Field label="Questions per session">
                  {(id) => (
                    <Select id={id} value={String(count)} onChange={(e) => setCount(Number(e.target.value))}>
                      {[3, 5, 8, 10].map((n) => <option key={n} value={n}>{n} questions</option>)}
                    </Select>
                  )}
                </Field>
              </div>
              <Button variant="primary" size="lg" onClick={start} disabled={all.length === 0}>
                <Play className="h-4 w-4" /> Start Mock Interview
              </Button>
            </CardBody>
          </Card>
        )}

        {active && current && (
          <Card className="animate-fade-in">
            <CardBody className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>Question {idx + 1} of {deck.length} · {job.company}</span>
                  <div className="flex items-center gap-2">
                    <Badge tone="primary">{current.category}</Badge>
                    <DifficultyBadge level={current.difficulty} />
                  </div>
                </div>
                <Progress value={((idx + 1) / deck.length) * 100} />
              </div>

              <div className="rounded-xl border border-border bg-elevated/60 p-5">
                <p className="text-lg font-medium leading-snug">{current.question}</p>
              </div>

              <Field label="Your practice answer (optional — outline before revealing)">
                {(id) => <Textarea id={id} rows={4} value={draftAnswer} onChange={(e) => setDraftAnswer(e.target.value)} placeholder="Outline your key points or STAR structure…" />}
              </Field>

              {!revealed ? (
                <Button variant="primary" onClick={() => setRevealed(true)}><Eye className="h-4 w-4" /> Reveal Reference Answer</Button>
              ) : (
                <div className="space-y-4 animate-fade-in">
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
                    <p className="mb-1 text-xs font-semibold text-primary">Reference Answer</p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{current.answer || 'No reference answer saved yet.'}</p>
                  </div>

                  <Field label="Personal notes (saved to this question)">
                    {(id) => <Textarea id={id} rows={2} value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="Add role-specific examples or metrics…" />}
                  </Field>

                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted">Rate your confidence to advance:</p>
                    <div className="flex flex-wrap gap-2">
                      {CONFIDENCE.map((c) => (
                        <Button key={c} variant={c === 'High' ? 'success' : c === 'Medium' ? 'secondary' : 'danger'} onClick={() => rate(c)}>
                          {c} Confidence
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </CardBody>
          </Card>
        )}

        {finished && (
          <Card className="animate-fade-in">
            <CardBody className="space-y-4 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-success/15 text-success"><CheckCircle2 className="h-6 w-6" /></div>
              <h3 className="text-lg font-semibold">Mock Interview Complete</h3>
              <p className="text-sm text-muted">
                <strong>{job.company}</strong> ({category}) · High confidence on <strong>{results.filter((r) => r.confidence === 'High').length}/{results.length}</strong> questions.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {results.map((r, i) => (
                  <span key={`${r.questionId}-${i}`} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-elevated/60 px-2.5 py-1 text-xs">
                    Q{i + 1} <ConfidenceBadge level={r.confidence} />
                  </span>
                ))}
              </div>
              <div className="pt-2">
                <Button variant="primary" onClick={() => { setDeck([]); setFinished(false); }}><RotateCcw className="h-4 w-4" /> Practice Again</Button>
              </div>
            </CardBody>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader title="Session History" subtitle={`${mocks.length} for ${job.company}`} action={<Sparkles className="h-4 w-4 text-primary" />} />
        <CardBody className="space-y-2.5 pt-3">
          {mocks.length === 0 ? (
            <EmptyState icon={<Play className="h-5 w-5" />} title="No sessions yet" hint={`Complete a mock interview to track your readiness for ${job.company}.`} />
          ) : (
            mocks.slice(0, 10).map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-xl border border-border bg-elevated/50 px-3.5 py-2.5 text-sm">
                <div>
                  <p className="font-medium">{m.category}</p>
                  <p className="text-[11px] text-muted">{formatDate(m.date)}</p>
                </div>
                <Badge tone={m.highConfidence / Math.max(m.total, 1) >= 0.7 ? 'success' : 'warning'}>
                  {m.highConfidence}/{m.total} High
                </Badge>
              </div>
            ))
          )}
        </CardBody>
      </Card>
    </div>
  );
}
