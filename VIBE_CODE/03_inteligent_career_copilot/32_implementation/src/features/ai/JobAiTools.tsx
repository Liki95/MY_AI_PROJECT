import { Check, Copy, Loader2, Mail, Settings2, Sparkles, Target } from 'lucide-react';
import { useState } from 'react';
import { ai, AiError, isFallbackSuggested, type FollowUpResult, type ResumeMatchResult } from '@/lib/ai';
import { getProviderAdapter } from '@/lib/providers';
import { go } from '@/lib/router';
import type { Job, Resume } from '@/lib/types';
import { cn, daysBetween } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form';

/**
 * Multi-provider AI assist (Ollama local by default, optional Personal Gemini key stored on device).
 * Handles Resume Match and Follow-Up drafts without any shared server API keys.
 */
export function JobAiTools({ job, resume }: { job: Pick<Job, 'company' | 'role' | 'jobDescription' | 'dateApplied'>; resume: Resume | undefined }) {
  const aiPreferences = useStore((s) => s.aiPreferences);
  const updateAiPreferences = useStore((s) => s.updateAiPreferences);
  const toast = useStore((s) => s.toast);

  const adapter = getProviderAdapter(aiPreferences.activeProvider);
  const activeModel = aiPreferences.selectedModels[adapter.id] || adapter.recommendedModels[0];

  const [matchBusy, setMatchBusy] = useState(false);
  const [match, setMatch] = useState<ResumeMatchResult | null>(null);
  const [matchErr, setMatchErr] = useState<{ message: string; fallback: boolean; code?: string } | null>(null);
  const [kind, setKind] = useState<'recruiter' | 'thank-you' | 'interview'>('recruiter');
  const [mailBusy, setMailBusy] = useState(false);
  const [mail, setMail] = useState<FollowUpResult | null>(null);
  const [mailErr, setMailErr] = useState<{ message: string; fallback: boolean; code?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function runMatch() {
    setMatchBusy(true); setMatchErr(null); setMatch(null);
    try {
      const { result } = await ai.resumeMatch({ jobDescription: job.jobDescription, resumeText: resume?.text ?? '', role: job.role, company: job.company });
      setMatch(result);
    } catch (e) {
      setMatchErr({
        message: e instanceof Error ? e.message : 'Resume match failed.',
        fallback: isFallbackSuggested(e),
        code: e instanceof AiError ? e.code : undefined,
      });
    } finally { setMatchBusy(false); }
  }

  async function runMail() {
    setMailBusy(true); setMailErr(null); setMail(null);
    try {
      const { result } = await ai.followUp({ kind, company: job.company, role: job.role, daysSince: job.dateApplied ? daysBetween(job.dateApplied) : undefined });
      setMail(result);
    } catch (e) {
      setMailErr({
        message: e instanceof Error ? e.message : 'Could not draft the email.',
        fallback: isFallbackSuggested(e),
        code: e instanceof AiError ? e.code : undefined,
      });
    } finally { setMailBusy(false); }
  }

  async function copy() {
    if (!mail) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${mail.subject}\n\n${mail.body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked */ }
  }

  const color = !match ? '' : match.score >= 75 ? 'text-success' : match.score >= 50 ? 'text-warning' : 'text-danger';

  function renderAiError(err: { message: string; fallback: boolean; code?: string }) {
    return (
      <div className="mt-3 space-y-2 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs text-danger" role="alert">
        <p>{err.message}</p>
        {err.fallback && (
          <div className="flex flex-wrap gap-2 pt-0.5">
            <Button size="sm" variant="secondary" onClick={() => go('settings')}>
              <Settings2 className="h-3.5 w-3.5" /> Configure Provider
            </Button>
            {aiPreferences.activeProvider !== 'ollama' && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  void updateAiPreferences({ activeProvider: 'ollama' });
                  toast('Switched fallback provider to local Ollama', 'info');
                }}
              >
                Switch back to Ollama
              </Button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/10 to-transparent p-4" aria-label="AI tools">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-primary" /> AI Assist <Badge tone="violet">{adapter.label} · {activeModel}</Badge>
        </h3>
        <button type="button" onClick={() => go('settings')} className="text-[11px] text-primary hover:underline">
          AI Settings
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium"><Target className="h-3.5 w-3.5" /> Resume Match</p>
          <p className="text-[11px] text-muted">Compares the job description with {resume ? `“${resume.name}”` : 'the selected resume'} using {adapter.label}.</p>
          <Button size="sm" variant="primary" onClick={runMatch} disabled={matchBusy}>
            {matchBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Analyze match
          </Button>
        </div>
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-medium"><Mail className="h-3.5 w-3.5" /> Follow-Up Generator</p>
          <div className="flex gap-2">
            <Select className="h-8 text-xs" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} aria-label="Email type">
              <option value="recruiter">Recruiter follow-up</option>
              <option value="thank-you">Thank-you note</option>
              <option value="interview">Post-interview follow-up</option>
            </Select>
            <Button size="sm" variant="primary" onClick={runMail} disabled={mailBusy}>
              {mailBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Draft'}
            </Button>
          </div>
        </div>
      </div>

      {matchErr && renderAiError(matchErr)}
      {match && (
        <div className="mt-4 space-y-3 rounded-xl border border-border bg-card/60 p-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className={cn('text-3xl font-semibold tabular-nums', color)}>{match.score}<span className="text-sm text-muted">/100</span></div>
            <p className="text-xs text-muted">{match.summary}</p>
          </div>
          <SkillRow title="Matching skills" items={match.matchingSkills} tone="success" />
          <SkillRow title="Missing skills" items={match.missingSkills} tone="danger" />
          <SkillRow title="Suggested keywords" items={match.suggestedKeywords} tone="primary" />
          {match.suggestedImprovements.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-medium text-muted">Suggested improvements (truthful edits only)</p>
              <ul className="list-disc space-y-1 pl-4 text-xs">{match.suggestedImprovements.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          )}
        </div>
      )}

      {mailErr && renderAiError(mailErr)}
      {mail && (
        <div className="mt-4 rounded-xl border border-border bg-card/60 p-3 animate-fade-in">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="truncate text-xs"><span className="text-muted">Subject:</span> <span className="font-medium">{mail.subject}</span></p>
            <Button size="sm" variant="ghost" onClick={copy}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy'}</Button>
          </div>
          <p className="whitespace-pre-wrap text-xs leading-relaxed">{mail.body}</p>
          <p className="mt-2 text-[10px] text-muted">AI-generated draft ({adapter.label}) — review and edit before sending.</p>
        </div>
      )}
    </section>
  );
}

function SkillRow({ title, items, tone }: { title: string; items: string[]; tone: 'success' | 'danger' | 'primary' }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="mb-1 text-[11px] font-medium text-muted">{title}</p>
      <div className="flex flex-wrap gap-1.5">{items.map((s) => <Badge key={s} tone={tone}>{s}</Badge>)}</div>
    </div>
  );
}
