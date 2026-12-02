import { useMemo, useState } from 'react';
import type { Interview, Job, JobStatus, WorkType } from '@/lib/types';
import { daysBetween } from '@/lib/utils';
import { useStore } from '@/store/useStore';

export type SortKey = 'recent' | 'company' | 'applied' | 'oldest';

export interface JobFilters {
  status: JobStatus | 'all';
  resume: string; // 'all' | 'none' | id
  workType: WorkType | 'all';
  sort: SortKey;
}

export const DEFAULT_FILTERS: JobFilters = { status: 'all', resume: 'all', workType: 'all', sort: 'recent' };

export function filterJobs(jobs: Job[], q: string, f: JobFilters): Job[] {
  const term = q.trim().toLowerCase();
  const out = jobs.filter((j) => {
    if (term && !`${j.company} ${j.role} ${j.location} ${j.notes} ${j.salary}`.toLowerCase().includes(term)) return false;
    if (f.status !== 'all' && j.status !== f.status) return false;
    if (f.workType !== 'all' && j.workType !== f.workType) return false;
    if (f.resume === 'none' && j.resumeId) return false;
    if (f.resume !== 'all' && f.resume !== 'none' && j.resumeId !== f.resume) return false;
    return true;
  });
  const by: Record<SortKey, (a: Job, b: Job) => number> = {
    recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
    oldest: (a, b) => a.dateSaved.localeCompare(b.dateSaved),
    company: (a, b) => a.company.localeCompare(b.company),
    applied: (a, b) => (b.dateApplied ?? '').localeCompare(a.dateApplied ?? ''),
  };
  return out.sort(by[f.sort]);
}

export function useJobFilters() {
  const jobs = useStore((s) => s.jobs);
  const search = useStore((s) => s.search);
  const setSearch = useStore((s) => s.setSearch);
  const [filters, setFilters] = useState<JobFilters>(DEFAULT_FILTERS);
  const filtered = useMemo(() => filterJobs(jobs, search, filters), [jobs, search, filters]);
  const active = search.trim() !== '' || filters.status !== 'all' || filters.resume !== 'all' || filters.workType !== 'all';
  return { filtered, filters, setFilters, search, setSearch, active, reset: () => { setFilters(DEFAULT_FILTERS); setSearch(''); } };
}

export const daysSinceApplied = (j: Job) => (j.dateApplied ? daysBetween(j.dateApplied) : null);

export const nextInterview = (jobId: string, interviews: Interview[]) =>
  interviews.filter((i) => i.jobId === jobId && i.status === 'Scheduled').sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
