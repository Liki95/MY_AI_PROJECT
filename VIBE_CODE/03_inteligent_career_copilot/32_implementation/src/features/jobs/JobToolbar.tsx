import { Search, SlidersHorizontal, X } from 'lucide-react';
import { JOB_STATUSES, WORK_TYPES, type Resume } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form';
import type { JobFilters, SortKey } from './filters';

export function JobToolbar({
  search, setSearch, filters, setFilters, resumes, active, reset, count,
}: {
  search: string; setSearch: (v: string) => void; filters: JobFilters; setFilters: (f: JobFilters) => void; resumes: Resume[]; active: boolean; reset: () => void; count: number;
}) {
  const patch = (p: Partial<JobFilters>) => setFilters({ ...filters, ...p });
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company, role, notes…" aria-label="Search jobs"
          className="h-10 w-full rounded-xl border border-border bg-elevated/60 pl-9 pr-3 text-sm placeholder:text-muted/70 focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/20" />
      </div>
      <SlidersHorizontal className="hidden h-4 w-4 text-muted sm:block" aria-hidden="true" />
      <Select className="h-10 w-auto min-w-[8.5rem]" aria-label="Filter by status" value={filters.status} onChange={(e) => patch({ status: e.target.value as JobFilters['status'] })}>
        <option value="all">All statuses</option>
        {JOB_STATUSES.map((s) => <option key={s}>{s}</option>)}
      </Select>
      <Select className="h-10 w-auto min-w-[8.5rem]" aria-label="Filter by resume" value={filters.resume} onChange={(e) => patch({ resume: e.target.value })}>
        <option value="all">All resumes</option>
        <option value="none">No resume</option>
        {resumes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
      </Select>
      <Select className="h-10 w-auto min-w-[8.5rem]" aria-label="Filter by work type" value={filters.workType} onChange={(e) => patch({ workType: e.target.value as JobFilters['workType'] })}>
        <option value="all">All work types</option>
        {WORK_TYPES.map((w) => <option key={w}>{w}</option>)}
      </Select>
      <Select className="h-10 w-auto min-w-[9rem]" aria-label="Sort jobs" value={filters.sort} onChange={(e) => patch({ sort: e.target.value as SortKey })}>
        <option value="recent">Sort: Recently updated</option>
        <option value="applied">Sort: Date applied</option>
        <option value="company">Sort: Company A–Z</option>
        <option value="oldest">Sort: Oldest saved</option>
      </Select>
      {active && <Button variant="ghost" size="sm" onClick={reset}><X className="h-3.5 w-3.5" /> Clear</Button>}
      <span className="ml-auto text-xs text-muted">{count} job{count === 1 ? '' : 's'}</span>
    </div>
  );
}
