import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';
import type { Confidence, Difficulty, JobStatus } from '@/lib/types';

type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'violet';
const tones: Record<Tone, string> = {
  neutral: 'bg-foreground/5 text-muted border-border',
  primary: 'bg-primary/15 text-primary dark:text-indigo-300 border-primary/30',
  success: 'bg-success/15 text-emerald-700 dark:text-emerald-400 border-success/30',
  warning: 'bg-warning/15 text-amber-700 dark:text-amber-400 border-warning/30',
  danger: 'bg-danger/15 text-red-700 dark:text-red-400 border-danger/30',
  info: 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/30',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-400 border-violet-500/30',
};

export function Badge({ tone = 'neutral', className, ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: Tone }) {
  return <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-5', tones[tone], className)} {...props} />;
}

export const STATUS_TONE: Record<JobStatus, Tone> = {
  Wishlist: 'neutral', Applied: 'primary', 'Follow-Up': 'warning', Interview: 'violet', Offer: 'success', Rejected: 'danger',
};
export const STATUS_COLOR: Record<JobStatus, string> = {
  Wishlist: '#94A3B8', Applied: '#6366F1', 'Follow-Up': '#F59E0B', Interview: '#8B5CF6', Offer: '#10B981', Rejected: '#EF4444',
};

export const StatusBadge = ({ status }: { status: JobStatus }) => <Badge tone={STATUS_TONE[status]}>{status}</Badge>;

export const ConfidenceBadge = ({ level }: { level: Confidence }) => (
  <Badge tone={level === 'High' ? 'success' : level === 'Medium' ? 'warning' : 'danger'}>{level} confidence</Badge>
);

export const DifficultyBadge = ({ level }: { level: Difficulty }) => (
  <Badge tone={level === 'Easy' ? 'success' : level === 'Medium' ? 'warning' : 'danger'}>{level}</Badge>
);
