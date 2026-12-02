import { CheckCircle2, Database, Download, Moon, RotateCcw, Sparkles, Sun, Trash2, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ai } from '@/lib/ai';
import { workspaceAnalytics } from '@/lib/analytics';
import { isDemoId } from '@/lib/demo';
import { downloadBlob, todayKey } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';

export function SettingsPage() {
  const {
    theme, setTheme, jobs, resumes, interviews, tasks,
    exportData, importData, loadDemo, clearDemo, clearAll, toast,
  } = useStore();
  const wsSummary = workspaceAnalytics(jobs);

  const [aiReady, setAiReady] = useState<boolean | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const hasDemo = jobs.some((j) => isDemoId(j.id)) || resumes.some((r) => isDemoId(r.id));

  useEffect(() => {
    void ai.status().then((s) => setAiReady(s.configured));
  }, []);

  async function doExport(includeFiles: boolean) {
    const blob = await exportData({ includeFiles });
    downloadBlob(blob, `ai-career-copilot-${includeFiles ? 'backup' : 'export'}-${todayKey()}.json`);
    toast(includeFiles ? 'Full backup downloaded' : 'JSON export downloaded');
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const { counts } = await importData(file, importMode);
      toast(`${importMode === 'replace' ? 'Restored' : 'Imported'} ${counts.jobs ?? 0} jobs, ${counts.resumes ?? 0} resumes`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import failed', 'error');
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Settings & Data Management" subtitle="Local-first storage, JSON backup & restore, demo workspace, and optional Gemini AI status." />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Appearance */}
        <Card>
          <CardHeader title="Appearance" subtitle="Dark mode is the default SaaS experience" />
          <CardBody className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Theme</p>
              <p className="text-xs text-muted">Currently using {theme} mode</p>
            </div>
            <div className="flex gap-2">
              <Button variant={theme === 'dark' ? 'primary' : 'secondary'} size="sm" onClick={() => setTheme('dark')}><Moon className="h-4 w-4" /> Dark</Button>
              <Button variant={theme === 'light' ? 'primary' : 'secondary'} size="sm" onClick={() => setTheme('light')}><Sun className="h-4 w-4" /> Light</Button>
            </div>
          </CardBody>
        </Card>

        {/* Optional Gemini AI Status */}
        <Card>
          <CardHeader title="AI Assist (Gemini · Server-Side)" subtitle="Optional — core app works 100% offline without AI" />
          <CardBody className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Gemini API Key</span>
              {aiReady === null ? (
                <Badge tone="neutral">Checking…</Badge>
              ) : aiReady ? (
                <Badge tone="success"><CheckCircle2 className="h-3 w-3" /> Configured on server</Badge>
              ) : (
                <Badge tone="warning">Not configured</Badge>
              )}
            </div>
            <p className="text-xs leading-relaxed text-muted">
              Your <code className="rounded bg-foreground/10 px-1">GEMINI_API_KEY</code> is loaded from <code className="rounded bg-foreground/10 px-1">.env</code> strictly on the server and never exposed to the browser. Powers Resume Match, Follow-Up Email Drafts, and AI Interview Question Coach.
            </p>
          </CardBody>
        </Card>
      </div>

      {/* Export / Import / Backup / Restore */}
      <Card>
        <CardHeader title="Data Backup & Portability" subtitle="Everything is stored locally in IndexedDB — export or restore anytime." action={<Database className="h-4 w-4 text-primary" />} />
        <CardBody className="space-y-5">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-elevated/50 p-3 text-center text-xs sm:grid-cols-4 lg:grid-cols-8">
            {[
              ['Jobs', jobs.length], ['Resumes', resumes.length], ['Interviews', interviews.length], ['Tasks', tasks.length],
              ['Workspaces', wsSummary.workspaceCount], ['Questions', wsSummary.totalQuestions], ['Projects', wsSummary.totalProjects], ['Notes', wsSummary.totalNotes],
            ].map(([label, n]) => (
              <div key={String(label)}>
                <p className="text-base font-semibold tabular-nums">{n}</p>
                <p className="text-[11px] text-muted">{label}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-border bg-elevated/40 p-4">
              <p className="text-sm font-semibold">Export &amp; Backup</p>
              <p className="text-xs text-muted">Download a portable JSON snapshot of all jobs, interviews, prep banks, and resumes.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button variant="secondary" size="sm" onClick={() => void doExport(false)}><Download className="h-4 w-4" /> Export JSON</Button>
                <Button variant="primary" size="sm" onClick={() => void doExport(true)}><Download className="h-4 w-4" /> Download Full Backup (with files)</Button>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-border bg-elevated/40 p-4">
              <p className="text-sm font-semibold">Import &amp; Restore</p>
              <p className="text-xs text-muted">Merge into existing records or perform a full restore from a backup file.</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button size="sm" variant={importMode === 'merge' ? 'primary' : 'secondary'} onClick={() => setImportMode('merge')}>Import (Merge)</Button>
                <Button size="sm" variant={importMode === 'replace' ? 'primary' : 'secondary'} onClick={() => setImportMode('replace')}>Restore (Replace)</Button>
                <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-elevated px-3 text-xs font-medium hover:border-primary/50">
                  <Upload className="h-3.5 w-3.5" /> Choose JSON…
                  <input type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
                </label>
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Demo mode & reset */}
      <Card>
        <CardHeader title="Demo Mode & Reset" subtitle="Load realistic sample data for presentations, or clear your local workspace." />
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={async () => { await loadDemo(); toast('Demo workspace loaded'); }}>
              <Sparkles className="h-4 w-4 text-primary" /> Load Demo Data
            </Button>
            {hasDemo && (
              <Button variant="secondary" onClick={async () => { await clearDemo(); toast('Demo items removed'); }}>
                <RotateCcw className="h-4 w-4" /> Remove Demo Items
              </Button>
            )}
          </div>
          <Button variant="danger" onClick={() => setConfirmClearAll(true)}>
            <Trash2 className="h-4 w-4" /> Reset Local Data
          </Button>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmClearAll}
        onClose={() => setConfirmClearAll(false)}
        title="Reset all local data?"
        message="This deletes all saved jobs (including their Interview Workspaces), resumes, interviews, and tasks on this device. Export a backup first if needed."
        confirmLabel="Reset Everything"
        onConfirm={async () => { await clearAll(); toast('Workspace reset'); }}
      />
    </div>
  );
}
