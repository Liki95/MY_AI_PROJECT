import { Brain, ExternalLink, FilePlus2, GitBranch, Linkedin, ListPlus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveJobResume, suggestVersionName } from '@/lib/resumeVersion';
import { goToResumeWorkspace, goToWorkspace } from '@/lib/router';
import { JOB_STATUSES, WORK_TYPES, type Job, type JobStatus, type WorkType } from '@/lib/types';
import { isLinkedInUrl, normalizeUrl, todayKey } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { JobAiTools } from '@/features/ai/JobAiTools';

interface FormState {
  url: string; company: string; role: string; location: string; workType: WorkType; salary: string; resumeId: string; status: JobStatus; dateApplied: string; notes: string; jobDescription: string;
}

const blank = (resumeId: string): FormState => ({ url: '', company: '', role: '', location: '', workType: 'Remote', salary: '', resumeId, status: 'Wishlist', dateApplied: '', notes: '', jobDescription: '' });

const fromJob = (j: Job): FormState => ({
  url: j.url, company: j.company, role: j.role, location: j.location, workType: j.workType, salary: j.salary, resumeId: j.resumeId ?? '', status: j.status,
  dateApplied: j.dateApplied ? j.dateApplied.slice(0, 10) : '', notes: j.notes, jobDescription: j.jobDescription,
});

export function JobDialog({ open, job, onClose }: { open: boolean; job: Job | null; onClose: () => void }) {
  const { jobs, resumes, addJob, updateJob, deleteJob, addTask, ensureWorkspace, createJobResumeVersion, toast } = useStore();
  // Read live job record so inline actions (like creating a job-specific resume version) reflect immediately
  const liveJob = job ? jobs.find((j) => j.id === job.id) ?? job : null;
  const activeResumes = resumes.filter((r) => !r.archived || r.id === liveJob?.resumeId);
  const defaultResume = resumes.find((r) => r.isDefault && !r.archived)?.id ?? '';
  const [f, setF] = useState<FormState>(blank(defaultResume));
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (open) { setF(liveJob ? fromJob(liveJob) : blank(defaultResume)); setErrors({}); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, job?.id]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const linkedin = isLinkedInUrl(f.url);

  function validate() {
    const e: typeof errors = {};
    if (!f.company.trim()) e.company = 'Company is required.';
    if (!f.role.trim()) e.role = 'Role title is required.';
    if (f.url.trim() && !normalizeUrl(f.url)) e.url = 'Enter a valid URL (for example https://www.linkedin.com/jobs/view/…).';
    if (f.dateApplied && f.dateApplied > todayKey()) e.dateApplied = 'Applied date cannot be in the future.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function save() {
    if (!validate()) return;
    const url = normalizeUrl(f.url);
    const common = {
      url, company: f.company.trim(), role: f.role.trim(), location: f.location.trim(), workType: f.workType, salary: f.salary.trim(), resumeId: f.resumeId || null, notes: f.notes, jobDescription: f.jobDescription,
    };
    const applied = f.dateApplied ? new Date(`${f.dateApplied}T12:00:00`).toISOString() : null;
    if (job) {
      updateJob(job.id, { ...common, dateApplied: applied ?? (f.status === 'Wishlist' ? null : job.dateApplied), status: f.status });
      toast('Job updated');
    } else {
      addJob({ ...common, status: f.status, dateApplied: applied ?? undefined });
      toast('Job saved');
    }
    onClose();
  }

  const resolvedResume = resolveJobResume({ resumeId: f.resumeId || null, resumeVersion: liveJob?.resumeVersion }, resumes);
  const effectiveResume = resolvedResume.masterResume || resolvedResume.version
    ? {
        ...(resolvedResume.masterResume ?? { id: resolvedResume.version!.id, fileName: null, fileType: null, fileSize: null, file: null, archived: false, isDefault: false, createdAt: resolvedResume.version!.createdAt }),
        name: resolvedResume.displayName,
        text: resolvedResume.effectiveText,
      }
    : undefined;
  const openUrl = normalizeUrl(f.url);

  return (
    <>
      <Dialog
        open={open} onClose={onClose} size="lg" title={job ? 'Edit job' : 'Save a job'}
        description={job ? `${job.role} at ${job.company}` : 'Paste a LinkedIn job URL, pick a resume, then apply manually on LinkedIn.'}
        footer={<>
          {job && <Button variant="danger" className="mr-auto" onClick={() => setConfirmDelete(true)}><Trash2 className="h-4 w-4" /> Delete</Button>}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save}>{job ? 'Save changes' : 'Save job'}</Button>
        </>}
      >
        <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Field label="LinkedIn job URL" error={errors.url} className="md:col-span-2" hint="Pasting a linkedin.com link is detected automatically. The app never logs in to or scrapes LinkedIn.">
            {(id) => (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Input id={id} value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://www.linkedin.com/jobs/view/1234567890" autoFocus={!job} />
                  {f.url && <Badge tone={linkedin ? 'info' : 'neutral'} className="absolute right-2 top-1/2 -translate-y-1/2">{linkedin ? <><Linkedin className="h-3 w-3" /> LinkedIn</> : 'Other'}</Badge>}
                </div>
                {openUrl && <Button variant="secondary" onClick={() => window.open(openUrl, '_blank', 'noopener,noreferrer')}><ExternalLink className="h-4 w-4" /> Open</Button>}
              </div>
            )}
          </Field>
          <Field label="Company *" error={errors.company}>{(id) => <Input id={id} value={f.company} onChange={(e) => set('company', e.target.value)} placeholder="Microsoft" />}</Field>
          <Field label="Role title *" error={errors.role}>{(id) => <Input id={id} value={f.role} onChange={(e) => set('role', e.target.value)} placeholder="Senior QA Engineer" />}</Field>
          <Field label="Location">{(id) => <Input id={id} value={f.location} onChange={(e) => set('location', e.target.value)} placeholder="Hyderabad, IN" />}</Field>
          <Field label="Work type">{(id) => <Select id={id} value={f.workType} onChange={(e) => set('workType', e.target.value as WorkType)}>{WORK_TYPES.map((w) => <option key={w}>{w}</option>)}</Select>}</Field>
          <Field label="Salary range">{(id) => <Input id={id} value={f.salary} onChange={(e) => set('salary', e.target.value)} placeholder="₹40–55 LPA" />}</Field>
          <Field label="Resume used">
            {(id) => (
              <Select id={id} value={f.resumeId} onChange={(e) => set('resumeId', e.target.value)}>
                <option value="">No resume selected</option>
                {activeResumes.map((r) => <option key={r.id} value={r.id}>{r.name}{r.isDefault ? ' (default)' : ''}{r.archived ? ' (archived)' : ''}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Status">{(id) => <Select id={id} value={f.status} onChange={(e) => set('status', e.target.value as JobStatus)}>{JOB_STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
          <Field label="Date applied" error={errors.dateApplied}>{(id) => <Input id={id} type="date" max={todayKey()} value={f.dateApplied} onChange={(e) => set('dateApplied', e.target.value)} />}</Field>
          <Field label="Notes" className="md:col-span-2">{(id) => <Textarea id={id} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Recruiter name, referral, things to remember…" />}</Field>
          <Field label="Job description (optional, used by AI Resume Match)" className="md:col-span-2" hint="Stored locally. Only sent to the AI service when you click “Analyze match”.">
            {(id) => <Textarea id={id} rows={4} value={f.jobDescription} onChange={(e) => set('jobDescription', e.target.value)} placeholder="Paste the job description here…" />}
          </Field>
          <button type="submit" className="hidden" aria-hidden="true" tabIndex={-1} />
        </form>

        {liveJob && (
          <div className="mt-5 space-y-4">
            {/* Job-Specific Resume Version Card */}
            <div className="rounded-xl border border-border bg-elevated/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <GitBranch className="h-4 w-4 text-primary" />
                    <p className="text-xs font-semibold">Job-Specific Resume Version</p>
                    {liveJob.resumeVersion ? <Badge tone="primary">Tailored</Badge> : <Badge tone="neutral">Using Master</Badge>}
                  </div>
                  {liveJob.resumeVersion ? (
                    <p className="mt-1 truncate text-xs text-muted">
                      <strong className="text-foreground">{liveJob.resumeVersion.versionName}</strong>
                      {liveJob.resumeVersion.parentResumeName ? ` · from ${liveJob.resumeVersion.parentResumeName}` : ''}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted">
                      Branch <strong className="text-foreground">{suggestVersionName(f.company || liveJob.company, f.role || liveJob.role)}</strong> from your master resume to track customization notes.
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {liveJob.resumeVersion ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        onClose();
                        goToResumeWorkspace(liveJob.id);
                      }}
                    >
                      <GitBranch className="h-3.5 w-3.5" /> Customize in Resume Workspace
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        const created = await createJobResumeVersion(liveJob.id, { parentResumeId: f.resumeId || null });
                        if (created) toast(`Created "${created.versionName}"`);
                      }}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" /> Create Job-Specific Version
                    </Button>
                  )}
                </div>
              </div>
              {liveJob.resumeVersion && (liveJob.resumeVersion.emphasize.length > 0 || liveJob.resumeVersion.notes) && (
                <div className="mt-2.5 space-y-1.5 border-t border-border/60 pt-2.5">
                  {liveJob.resumeVersion.emphasize.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {liveJob.resumeVersion.emphasize.map((t) => <Badge key={t} tone="success">+ {t}</Badge>)}
                      {liveJob.resumeVersion.reduceEmphasis.map((t) => <Badge key={t} tone="warning">− {t}</Badge>)}
                    </div>
                  )}
                  {liveJob.resumeVersion.notes && <p className="text-xs text-muted">{liveJob.resumeVersion.notes}</p>}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  ensureWorkspace(liveJob.id);
                  onClose();
                  goToWorkspace(liveJob.id);
                }}
              >
                <Brain className="h-4 w-4" /> Open Interview Workspace
              </Button>
              <Button variant="secondary" size="sm" onClick={() => {
                addTask({ title: `Follow up: ${liveJob.company} — ${liveJob.role}`, type: 'Follow-Up', jobId: liveJob.id, priority: 'Medium', dueDate: todayKey(new Date(Date.now() + 3 * 86_400_000)) });
                toast('Follow-up task created for 3 days from now');
              }}><ListPlus className="h-4 w-4" /> Create follow-up task</Button>
            </div>
            <JobAiTools job={{ company: f.company, role: f.role, jobDescription: f.jobDescription, dateApplied: liveJob.dateApplied }} resume={effectiveResume} />
          </div>
        )}
      </Dialog>
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this job?" message="The job will be removed. Linked tasks and interviews are kept but unlinked." onConfirm={() => { if (job) { deleteJob(job.id); toast('Job deleted'); onClose(); } }} />
    </>
  );
}
