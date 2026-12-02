import { Briefcase, ExternalLink, GitBranch, Linkedin, Plus } from 'lucide-react';
import { useState } from 'react';
import { resolveJobResume } from '@/lib/resumeVersion';
import { type Job } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, PageHeader } from '@/components/ui/card';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { daysSinceApplied, useJobFilters } from './filters';
import { JobDialog } from './JobDialog';
import { JobToolbar } from './JobToolbar';

export function OpenJobButton({ job, size = 'sm' }: { job: Job; size?: 'sm' | 'md' }) {
  if (!job.url) return null;
  return (
    <Button variant="secondary" size={size} onClick={(e) => { e.stopPropagation(); window.open(job.url, '_blank', 'noopener,noreferrer'); }} title="Opens the job on LinkedIn in a new tab — apply manually there">
      {job.source === 'LinkedIn' ? <Linkedin className="h-3.5 w-3.5 text-sky-400" /> : <ExternalLink className="h-3.5 w-3.5" />} Open LinkedIn Job
    </Button>
  );
}

export function JobsPage() {
  const resumes = useStore((s) => s.resumes);
  const jobs = useStore((s) => s.jobs);
  const { filtered, filters, setFilters, search, setSearch, active, reset } = useJobFilters();
  const [editing, setEditing] = useState<Job | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="animate-fade-in">
      <PageHeader title="Jobs" subtitle="Every role you are tracking — LinkedIn links, resume used and current status."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Add job</Button>} />
      <JobToolbar search={search} setSearch={setSearch} filters={filters} setFilters={setFilters} resumes={resumes} active={active} reset={reset} count={filtered.length} />

      {jobs.length === 0 ? (
        <EmptyState icon={<Briefcase className="h-6 w-6" />} title="No jobs yet" hint="Copy a LinkedIn job URL, paste it here and start tracking. You can also load demo data in Settings."
          action={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Save your first job</Button>} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Briefcase className="h-6 w-6" />} title="No jobs match your filters" action={<Button onClick={reset}>Clear filters</Button>} />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted">
                  <th className="px-5 py-3 font-medium">Company / Role</th><th className="px-3 py-3 font-medium">Status</th><th className="px-3 py-3 font-medium">Resume</th>
                  <th className="px-3 py-3 font-medium">Saved</th><th className="px-3 py-3 font-medium">Applied</th><th className="px-3 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((j) => {
                  const days = daysSinceApplied(j);
                  const r = resolveJobResume(j, resumes);
                  return (
                    <tr key={j.id} className="group cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-foreground/[0.03]" onClick={() => setEditing(j)}>
                      <td className="px-5 py-3.5">
                        <p className="font-medium">{j.company}</p>
                        <p className="text-xs text-muted">{j.role}{j.location ? ` · ${j.location}` : ''}{j.workType ? ` · ${j.workType}` : ''}</p>
                      </td>
                      <td className="px-3 py-3.5"><StatusBadge status={j.status} /></td>
                      <td className="px-3 py-3.5 text-muted">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={r.isCustomVersion ? 'font-medium text-foreground' : ''}>{r.displayName === 'No resume' ? '—' : r.displayName}</span>
                          {r.isCustomVersion && <Badge tone="primary"><GitBranch className="h-3 w-3" /> Tailored</Badge>}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-muted">{formatDate(j.dateSaved, { month: 'short', day: 'numeric' })}</td>
                      <td className="px-3 py-3.5 text-muted">{j.dateApplied ? `${formatDate(j.dateApplied, { month: 'short', day: 'numeric' })} · ${days}d` : '—'}</td>
                      <td className="px-3 py-3.5 text-right"><OpenJobButton job={j} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <JobDialog open={creating || !!editing} job={editing} onClose={() => { setCreating(false); setEditing(null); }} />
    </div>
  );
}
