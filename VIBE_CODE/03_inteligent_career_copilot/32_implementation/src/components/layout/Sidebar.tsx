import {
  BarChart3, Brain, Briefcase, CalendarCheck, FileText, KanbanSquare, LayoutDashboard, ListChecks, Settings, Sparkles, type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Route } from '@/lib/router';
import { useStore } from '@/store/useStore';
import { tasksDue } from '@/lib/analytics';

export const NAV: { id: Route; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'jobs', label: 'Jobs', icon: Briefcase },
  { id: 'kanban', label: 'Kanban Board', icon: KanbanSquare },
  { id: 'resumes', label: 'Resume Manager', icon: FileText },
  { id: 'interviews', label: 'Interviews', icon: CalendarCheck },
  { id: 'prep', label: 'Interview Prep', icon: Brain },
  { id: 'tasks', label: 'Tasks', icon: ListChecks },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-primary shadow-lg shadow-primary/30">
        <Sparkles className="h-[18px] w-[18px] text-white" />
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className="text-[15px] font-semibold tracking-tight">Career Copilot</p>
          <p className="text-[10px] text-muted">Local-first job search</p>
        </div>
      )}
    </div>
  );
}

export function Sidebar({ route, onNavigate, onClose }: { route: Route; onNavigate: (r: Route) => void; onClose?: () => void }) {
  const tasks = useStore((s) => s.tasks);
  const authUser = useStore((s) => s.authUser);
  const due = tasksDue(tasks);
  return (
    <nav className="flex h-full w-64 shrink-0 flex-col border-r border-border bg-sidebar" aria-label="Main navigation">
      <div className="px-5 py-5"><Logo /></div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.map(({ id, label, icon: Icon }) => {
          const active = route === id;
          return (
            <li key={id}>
              <button
                onClick={() => { onNavigate(id); onClose?.(); }}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                  active ? 'bg-primary/15 text-foreground' : 'text-muted hover:bg-foreground/5 hover:text-foreground',
                )}
              >
                {active && <span className="absolute left-0 top-2 h-[calc(100%-1rem)] w-[3px] rounded-r-full bg-primary" />}
                <Icon className={cn('h-[18px] w-[18px] transition-colors', active ? 'text-primary' : 'group-hover:text-foreground')} />
                <span className="flex-1 text-left">{label}</span>
                {id === 'tasks' && due > 0 && <span className="rounded-full bg-danger/90 px-1.5 text-[10px] font-semibold text-white">{due}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => { onNavigate('settings'); onClose?.(); }}
        className="m-3 rounded-xl border border-border bg-elevated/50 p-3 text-left transition-colors hover:border-primary/40"
      >
        {authUser ? (
          <>
            <p className="text-xs font-medium text-success">Cloud Synced · Offline-Ready</p>
            <p className="mt-0.5 truncate text-[11px] leading-snug text-muted">{authUser.email || authUser.displayName || 'Google Workspace'}</p>
          </>
        ) : (
          <>
            <p className="text-xs font-medium">Guest Mode · Local Cache</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">Sign in with Google to sync across devices.</p>
          </>
        )}
      </button>
      <div className="px-5 pb-4 text-[10px] text-muted">AI Career Copilot · v2.1</div>
    </nav>
  );
}
