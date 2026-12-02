import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useRoute } from '@/lib/router';
import { useStore } from '@/store/useStore';
import { Sidebar } from '@/components/layout/Sidebar';
import { Topbar } from '@/components/layout/Topbar';
import { Toaster } from '@/components/ui/misc';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { JobsPage } from '@/features/jobs/JobsPage';
import { JobDialog } from '@/features/jobs/JobDialog';
import { KanbanBoard } from '@/features/kanban/KanbanBoard';
import { ResumesPage } from '@/features/resumes/ResumesPage';
import { InterviewsPage } from '@/features/interviews/InterviewsPage';
import { InterviewPrepPage } from '@/features/prep/InterviewPrepPage';
import { TasksPage } from '@/features/tasks/TasksPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { GuestMigrationDialog } from '@/features/auth/GuestMigrationDialog';
import { SettingsPage } from '@/features/settings/SettingsPage';

export default function App() {
  const [route, navigate, param] = useRoute();
  const init = useStore((s) => s.init);
  const ready = useStore((s) => s.ready);
  const loadError = useStore((s) => s.loadError);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    void init();
  }, [init]);

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen lg:block">
        <Sidebar route={route} onNavigate={navigate} />
      </aside>

      {/* Mobile / tablet drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="presentation">
          <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
          <div className="relative z-10 flex h-full">
            <Sidebar route={route} onNavigate={navigate} onClose={() => setDrawerOpen(false)} />
            <button
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
              className="m-3 flex h-9 w-9 items-center justify-center rounded-xl bg-card text-foreground shadow-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawerOpen(true)} onAddJob={() => setQuickAddOpen(true)} />

        {loadError && (
          <div className="mx-4 mt-4 flex items-center gap-2.5 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger md:mx-8" role="alert">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-6 md:px-8">
          {!ready ? (
            <div className="flex h-64 items-center justify-center text-sm text-muted">Loading local workspace…</div>
          ) : (
            <>
              {route === 'dashboard' && <DashboardPage onAddJob={() => setQuickAddOpen(true)} />}
              {route === 'jobs' && <JobsPage />}
              {route === 'kanban' && <KanbanBoard />}
              {route === 'resumes' && <ResumesPage selectedJobId={param} />}
              {route === 'interviews' && <InterviewsPage />}
              {route === 'prep' && <InterviewPrepPage selectedJobId={param} onAddJob={() => setQuickAddOpen(true)} />}
              {route === 'tasks' && <TasksPage />}
              {route === 'analytics' && <AnalyticsPage />}
              {route === 'settings' && <SettingsPage />}
            </>
          )}
        </main>
      </div>

      <JobDialog open={quickAddOpen} job={null} onClose={() => setQuickAddOpen(false)} />
      <GuestMigrationDialog />
      <Toaster />
    </div>
  );
}
