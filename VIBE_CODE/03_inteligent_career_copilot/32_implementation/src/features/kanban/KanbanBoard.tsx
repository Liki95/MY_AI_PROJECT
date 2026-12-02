import {
  DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { Brain, Clock, GripVertical, KanbanSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { resolveJobResume } from '@/lib/resumeVersion';
import { goToWorkspace } from '@/lib/router';
import { JOB_STATUSES, type Job, type JobStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Button } from '@/components/ui/button';
import { EmptyState, PageHeader } from '@/components/ui/card';
import { Select } from '@/components/ui/form';
import { STATUS_COLOR } from '@/components/ui/badge';
import { daysSinceApplied, useJobFilters } from '@/features/jobs/filters';
import { JobDialog } from '@/features/jobs/JobDialog';
import { JobToolbar } from '@/features/jobs/JobToolbar';
import { OpenJobButton } from '@/features/jobs/JobsPage';

function CardBody({ job, resumeName, dragging, onMove, onWorkspace, handle }: { job: Job; resumeName: string; dragging?: boolean; onMove?: (s: JobStatus) => void; onWorkspace?: () => void; handle?: React.HTMLAttributes<HTMLButtonElement> }) {
  const days = daysSinceApplied(job);
  return (
    <div className={cn('group rounded-xl border border-border bg-elevated/80 p-3.5 text-left shadow-sm transition-all', dragging ? 'rotate-[1.5deg] border-primary/60 shadow-glow' : 'hover:border-primary/40 hover:bg-elevated')}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{job.company}</p>
          <p className="truncate text-xs text-muted">{job.role}</p>
        </div>
        {handle && <button {...handle} aria-label={`Drag ${job.company}`} className="-mr-1 cursor-grab touch-none rounded-md p-1 text-muted/60 hover:bg-foreground/5 hover:text-foreground active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>}
      </div>
      <p className="mt-2 truncate text-[11px] text-muted">📄 {resumeName}</p>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] text-muted"><Clock className="h-3 w-3" />{days === null ? 'Not applied' : days === 0 ? 'Applied today' : `${days}d since applied`}</span>
        {job.workType && <span className="rounded-md bg-foreground/5 px-1.5 py-0.5 text-[10px] text-muted">{job.workType}</span>}
      </div>
      {!dragging && (
        <div className="mt-3 space-y-2">
          {job.status === 'Interview' && onWorkspace && (
            <Button
              variant="primary"
              size="sm"
              className="w-full"
              onClick={(e) => {
                e.stopPropagation();
                onWorkspace();
              }}
            >
              <Brain className="h-3.5 w-3.5" /> Open Interview Workspace
            </Button>
          )}
          <div className="flex items-center gap-2">
            <OpenJobButton job={job} />
            {onMove && (
              <Select className="h-8 min-w-0 flex-1 px-2 text-xs" aria-label={`Move ${job.company} to`} value={job.status} onClick={(e) => e.stopPropagation()} onChange={(e) => onMove(e.target.value as JobStatus)}>
                {JOB_STATUSES.map((s) => <option key={s}>{s}</option>)}
              </Select>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function DraggableCard({ job, resumeName, onOpen, onMove, onWorkspace }: { job: Job; resumeName: string; onOpen: () => void; onMove: (s: JobStatus) => void; onWorkspace: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: job.id, data: { status: job.status } });
  return (
    <div ref={setNodeRef} className={cn('cursor-pointer transition-opacity', isDragging && 'opacity-30')} onClick={onOpen}>
      <CardBody job={job} resumeName={resumeName} onMove={onMove} onWorkspace={onWorkspace} handle={{ ...attributes, ...listeners }} />
    </div>
  );
}

function Column({ status, jobs, resumeLabel, onOpen, onMove, onWorkspace, onAdd }: { status: JobStatus; jobs: Job[]; resumeLabel: (j: Job) => string; onOpen: (j: Job) => void; onMove: (id: string, s: JobStatus) => void; onWorkspace: (id: string) => void; onAdd: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section aria-label={`${status} column`} className={cn('flex max-h-full w-[300px] shrink-0 flex-col rounded-2xl border bg-card/60 transition-colors', isOver ? 'border-primary/70 bg-primary/5' : 'border-border')}>
      <header className="flex items-center justify-between px-4 pb-2 pt-3.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[status] }} />
          <h2 className="text-sm font-semibold">{status}</h2>
          <span className="rounded-full bg-foreground/10 px-2 text-xs tabular-nums text-muted" aria-label={`${jobs.length} jobs`}>{jobs.length}</span>
        </div>
        {status === 'Wishlist' && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onAdd} aria-label="Add job"><Plus className="h-4 w-4" /></Button>}
      </header>
      <div ref={setNodeRef} className="flex-1 space-y-2.5 overflow-y-auto px-3 pb-3 pt-1" style={{ minHeight: 120 }}>
        {jobs.map((j) => <DraggableCard key={j.id} job={j} resumeName={resumeLabel(j)} onOpen={() => onOpen(j)} onMove={(s) => onMove(j.id, s)} onWorkspace={() => onWorkspace(j.id)} />)}
        {jobs.length === 0 && <div className="rounded-xl border border-dashed border-border px-3 py-8 text-center text-xs text-muted">Drop jobs here</div>}
      </div>
    </section>
  );
}

export function KanbanBoard() {
  const resumes = useStore((s) => s.resumes);
  const jobsAll = useStore((s) => s.jobs);
  const moveJob = useStore((s) => s.moveJob);
  const ensureWorkspace = useStore((s) => s.ensureWorkspace);
  const { filtered, filters, setFilters, search, setSearch, active, reset } = useJobFilters();
  const [dragId, setDragId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Job | null>(null);
  const [creating, setCreating] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }));
  const resumeLabel = (j: Job) => {
    const r = resolveJobResume(j, resumes);
    return r.isCustomVersion ? `${r.displayName} (Tailored)` : r.displayName;
  };
  const dragging = dragId ? jobsAll.find((j) => j.id === dragId) : undefined;

  const onStart = (e: DragStartEvent) => setDragId(String(e.active.id));
  const onEnd = (e: DragEndEvent) => {
    setDragId(null);
    const target = e.over?.id as JobStatus | undefined;
    if (target && (JOB_STATUSES as readonly string[]).includes(target)) moveJob(String(e.active.id), target);
  };
  const openWorkspace = (jobId: string) => {
    ensureWorkspace(jobId);
    goToWorkspace(jobId);
  };

  return (
    <div className="flex h-[calc(100vh-4rem-3rem)] min-h-[520px] flex-col animate-fade-in">
      <PageHeader title="Kanban Board" subtitle="Drag cards between columns — moving to Interview automatically creates a Job-Specific Interview Workspace."
        actions={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Add job</Button>} />
      <JobToolbar search={search} setSearch={setSearch} filters={filters} setFilters={setFilters} resumes={resumes} active={active} reset={reset} count={filtered.length} />
      {jobsAll.length === 0 ? (
        <EmptyState icon={<KanbanSquare className="h-6 w-6" />} title="Your board is empty" hint="Save a LinkedIn job to see it appear in the Wishlist column." action={<Button variant="primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> Save a job</Button>} />
      ) : (
        <DndContext sensors={sensors} onDragStart={onStart} onDragEnd={onEnd} onDragCancel={() => setDragId(null)}>
          <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto pb-3">
            {JOB_STATUSES.map((s) => (
              <Column key={s} status={s} jobs={filtered.filter((j) => j.status === s)} resumeLabel={resumeLabel} onOpen={setEditing} onMove={moveJob} onWorkspace={openWorkspace} onAdd={() => setCreating(true)} />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180 }}>{dragging && <div className="w-[276px]"><CardBody job={dragging} resumeName={resumeLabel(dragging)} dragging /></div>}</DragOverlay>
        </DndContext>
      )}
      <JobDialog open={creating || !!editing} job={editing} onClose={() => { setCreating(false); setEditing(null); }} />
    </div>
  );
}
