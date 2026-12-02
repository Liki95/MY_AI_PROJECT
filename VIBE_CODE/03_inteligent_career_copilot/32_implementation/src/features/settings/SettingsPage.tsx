import {
  CheckCircle2, Cloud, CloudOff, Cpu, Database, Download, KeyRound, Loader2, LogIn, LogOut, Moon, RefreshCw, RotateCcw,
  ShieldCheck, Sparkles, Sun, Trash2, Upload,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ai, type ProviderStatus } from '@/lib/ai';
import { workspaceAnalytics } from '@/lib/analytics';
import { isDemoId } from '@/lib/demo';
import { clearRuntimeFirebaseConfig, isFirebaseConfigured, saveRuntimeFirebaseConfig } from '@/lib/firebase';
import { clearLocalApiKey, getLocalApiKey, setLocalApiKey } from '@/lib/localSecrets';
import { getProviderAdapter, PROVIDER_REGISTRY } from '@/lib/providers';
import { AI_PROVIDERS, type AiProviderId, type GeminiMode } from '@/lib/types';
import { downloadBlob, formatDate, todayKey } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, PageHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';

export function SettingsPage() {
  const {
    theme, setTheme, jobs, resumes, interviews, tasks,
    authUser, syncStatus, pendingSyncCount, lastSyncedAt, aiPreferences,
    signInWithGoogle, signOut, syncNow, updateAiPreferences,
    exportData, importData, loadDemo, clearDemo, clearAll, toast,
  } = useStore();
  const wsSummary = workspaceAnalytics(jobs);

  const [providerStatus, setProviderStatus] = useState<ProviderStatus | null>(null);
  const [checkingAi, setCheckingAi] = useState(false);
  const [geminiKeyDraft, setGeminiKeyDraft] = useState(() => getLocalApiKey('gemini'));
  const [ollamaUrlDraft, setOllamaUrlDraft] = useState(aiPreferences.ollamaBaseUrl);

  const [showFbSetup, setShowFbSetup] = useState(false);
  const [fbJson, setFbJson] = useState('');
  const fbReady = isFirebaseConfigured();

  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const hasDemo = jobs.some((j) => isDemoId(j.id)) || resumes.some((r) => isDemoId(r.id));

  useEffect(() => {
    setOllamaUrlDraft(aiPreferences.ollamaBaseUrl);
  }, [aiPreferences.ollamaBaseUrl]);

  async function refreshAiStatus() {
    setCheckingAi(true);
    try {
      const s = await ai.status(aiPreferences);
      setProviderStatus(s);
    } finally {
      setCheckingAi(false);
    }
  }

  useEffect(() => {
    void refreshAiStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiPreferences.activeProvider, aiPreferences.ollamaBaseUrl, aiPreferences.geminiMode]);

  const activeAdapter = getProviderAdapter(aiPreferences.activeProvider);
  const activeModel = aiPreferences.selectedModels[activeAdapter.id] || activeAdapter.recommendedModels[0];

  async function savePersonalGeminiKey() {
    setLocalApiKey('gemini', geminiKeyDraft);
    toast(geminiKeyDraft.trim() ? 'Personal Gemini key saved on this device only' : 'Personal Gemini key cleared');
    await refreshAiStatus();
  }

  function saveFirebaseJson() {
    try {
      const parsed = JSON.parse(fbJson) as Record<string, string>;
      if (!parsed.apiKey || !parsed.authDomain || !parsed.projectId || !parsed.appId) {
        toast('Config JSON must include apiKey, authDomain, projectId, and appId.', 'error');
        return;
      }
      saveRuntimeFirebaseConfig({
        apiKey: parsed.apiKey,
        authDomain: parsed.authDomain,
        projectId: parsed.projectId,
        storageBucket: parsed.storageBucket || `${parsed.projectId}.firebasestorage.app`,
        messagingSenderId: parsed.messagingSenderId,
        appId: parsed.appId,
      });
      toast('Firebase config saved locally — reload the page to activate Google Sign-In & Sync.');
      setShowFbSetup(false);
    } catch {
      toast('Invalid JSON object. Paste your Firebase Web App config JSON.', 'error');
    }
  }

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
      <PageHeader title="Settings & Cloud Sync" subtitle="Google account sync (Firestore + Cloud Storage), per-user AI providers, offline IndexedDB cache, and backups." />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Account & Multi-Device Cloud Sync */}
        <Card>
          <CardHeader
            title="Account & Cross-Device Sync"
            subtitle="Firestore + Firebase Storage cloud truth with offline-first IndexedDB cache"
            action={
              authUser ? (
                <Badge tone={syncStatus === 'offline' ? 'warning' : 'success'}>
                  {syncStatus === 'offline' ? <CloudOff className="h-3 w-3" /> : <Cloud className="h-3 w-3" />}
                  {syncStatus === 'syncing' ? `Syncing (${pendingSyncCount})` : syncStatus === 'offline' ? 'Offline' : 'Synced'}
                </Badge>
              ) : (
                <Badge tone="neutral">Guest Mode</Badge>
              )
            }
          />
          <CardBody className="space-y-4">
            {authUser ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-elevated/50 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {authUser.photoURL ? (
                      <img src={authUser.photoURL} alt={authUser.displayName || 'User'} className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-primary">
                        {(authUser.displayName || authUser.email || 'U').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{authUser.displayName || 'Google Account'}</p>
                      <p className="truncate text-xs text-muted">{authUser.email}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void syncNow()}>
                      <RefreshCw className="h-3.5 w-3.5" /> Sync Now
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void signOut()}>
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted">
                  Isolated workspace active on this device. Uploaded resume PDF/DOCX files sync via Firebase Cloud Storage.
                  {lastSyncedAt ? ` Last synced: ${formatDate(lastSyncedAt)}.` : ''}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed text-muted">
                  You are currently in <strong>Guest Mode</strong> (100% local IndexedDB storage). Sign in with Google to synchronize jobs, tailored resume versions, uploaded files, and interview workspaces across Laptop, Mobile, and Tablet.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!fbReady}
                    onClick={() => void signInWithGoogle().catch((e) => toast(e instanceof Error ? e.message : 'Sign-in failed', 'error'))}
                  >
                    <LogIn className="h-4 w-4" /> Sign in with Google to sync across devices
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => setShowFbSetup((v) => !v)}>
                    {fbReady ? 'Firebase Config' : 'Configure Firebase'}
                  </Button>
                </div>
                {!fbReady && (
                  <p className="text-[11px] text-warning">
                    Firebase Web Config is not set yet. Guest Mode works offline; click “Configure Firebase” or set <code className="rounded bg-foreground/10 px-1">VITE_FIREBASE_*</code> in <code className="rounded bg-foreground/10 px-1">.env</code>.
                  </p>
                )}
              </div>
            )}

            {showFbSetup && (
              <div className="space-y-2.5 rounded-xl border border-border bg-elevated/40 p-3 animate-fade-in">
                <Field label="Firebase Web App Config (JSON)" hint="Paste the firebaseConfig object from Firebase Console → Project Settings.">
                  {(id) => (
                    <Textarea
                      id={id}
                      rows={4}
                      value={fbJson}
                      onChange={(e) => setFbJson(e.target.value)}
                      placeholder='{"apiKey":"...","authDomain":"...","projectId":"...","storageBucket":"...","appId":"..."}'
                    />
                  )}
                </Field>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" onClick={saveFirebaseJson}>Save Firebase Config</Button>
                  <Button size="sm" variant="ghost" onClick={() => { clearRuntimeFirebaseConfig(); toast('Cleared runtime Firebase config'); }}>Reset Config</Button>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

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
      </div>

      {/* Multi-Provider Per-User AI Settings */}
      <Card>
        <CardHeader
          title="AI Provider Settings (Per-User · Device-Local Secrets)"
          subtitle="Provider, model & temperature preferences sync across devices. API keys NEVER leave this device or sync to Firestore."
          action={
            <div className="flex items-center gap-2">
              {checkingAi ? (
                <Badge tone="neutral"><Loader2 className="h-3 w-3 animate-spin" /> Checking…</Badge>
              ) : providerStatus?.ready ? (
                <Badge tone="success"><CheckCircle2 className="h-3 w-3" /> {activeAdapter.label} Ready</Badge>
              ) : (
                <Badge tone="warning">Setup Needed</Badge>
              )}
              <Button size="sm" variant="secondary" onClick={() => void refreshAiStatus()}>Test Connection</Button>
            </div>
          }
        />
        <CardBody className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="Active AI Provider (Default: Ollama)">
              {(id) => (
                <Select
                  id={id}
                  value={aiPreferences.activeProvider}
                  onChange={(e) => void updateAiPreferences({ activeProvider: e.target.value as AiProviderId })}
                >
                  {AI_PROVIDERS.map((p) => {
                    const meta = PROVIDER_REGISTRY[p];
                    return (
                      <option key={p} value={p}>
                        {meta.label}{p === 'ollama' ? ' — Default' : ''}
                      </option>
                    );
                  })}
                </Select>
              )}
            </Field>

            <Field label="Selected Model" hint={`Recommended: ${activeAdapter.recommendedModels.join(', ')}`}>
              {(id) => (
                <div className="flex gap-2">
                  <Input
                    id={id}
                    value={activeModel}
                    onChange={(e) =>
                      void updateAiPreferences({
                        selectedModels: { ...aiPreferences.selectedModels, [activeAdapter.id]: e.target.value },
                      })
                    }
                    placeholder={activeAdapter.recommendedModels[0]}
                  />
                  <Select
                    className="w-36"
                    aria-label="Pick recommended model"
                    value={activeAdapter.recommendedModels.includes(activeModel) ? activeModel : ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        void updateAiPreferences({
                          selectedModels: { ...aiPreferences.selectedModels, [activeAdapter.id]: e.target.value },
                        });
                      }
                    }}
                  >
                    <option value="">Presets…</option>
                    {(providerStatus?.availableModels?.length ? providerStatus.availableModels : activeAdapter.recommendedModels).map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </Select>
                </div>
              )}
            </Field>

            <Field label={`Temperature (${aiPreferences.temperature.toFixed(1)})`} hint="Synced across devices (0.0 = deterministic, 0.7 = creative)">
              {(id) => (
                <input
                  id={id}
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={aiPreferences.temperature}
                  onChange={(e) => void updateAiPreferences({ temperature: Number(e.target.value) })}
                  className="mt-2.5 w-full accent-indigo-500"
                />
              )}
            </Field>
          </div>

          {/* Ollama Setup & Guidance */}
          {aiPreferences.activeProvider === 'ollama' && (
            <div className="space-y-3 rounded-xl border border-border bg-elevated/40 p-4">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="Ollama Endpoint URL" className="min-w-[260px] flex-1" hint="Default: http://localhost:11434">
                  {(id) => <Input id={id} value={ollamaUrlDraft} onChange={(e) => setOllamaUrlDraft(e.target.value)} placeholder="http://localhost:11434" />}
                </Field>
                <Button size="sm" variant="secondary" onClick={() => { void updateAiPreferences({ ollamaBaseUrl: ollamaUrlDraft }); toast('Ollama endpoint updated'); }}>
                  Save Endpoint
                </Button>
              </div>
              {providerStatus && !providerStatus.ready && (
                <div className="rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-relaxed">
                  <p className="font-semibold text-warning">{providerStatus.detail}</p>
                  <p className="mt-1 text-muted">
                    Setup: Install Ollama, run <code className="rounded bg-foreground/10 px-1">ollama pull llama3.2</code> (or <code className="rounded bg-foreground/10 px-1">qwen3</code>, <code className="rounded bg-foreground/10 px-1">deepseek-r1</code>, <code className="rounded bg-foreground/10 px-1">mistral</code>), and ensure <code className="rounded bg-foreground/10 px-1">OLLAMA_ORIGINS=*</code> is set when using the deployed HTTPS app — or switch to <strong>Google Gemini (Personal Key)</strong> above.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Personal Gemini Configuration (Device-Local Only) */}
          {aiPreferences.activeProvider === 'gemini' && (
            <div className="space-y-3 rounded-xl border border-border bg-elevated/40 p-4">
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Gemini Mode">
                  {(id) => (
                    <Select
                      id={id}
                      value={aiPreferences.geminiMode}
                      onChange={(e) => void updateAiPreferences({ geminiMode: e.target.value as GeminiMode })}
                    >
                      <option value="personal">A. Personal Gemini Key (Active)</option>
                      <option value="platform">B. Platform Gemini (Future Architecture)</option>
                    </Select>
                  )}
                </Field>
                <Field
                  label="Personal Gemini API Key"
                  hint="Stored strictly on this device — NEVER synchronized or stored in Firestore."
                >
                  {(id) => (
                    <div className="flex gap-2">
                      <Input
                        id={id}
                        type="password"
                        value={geminiKeyDraft}
                        onChange={(e) => setGeminiKeyDraft(e.target.value)}
                        placeholder="AIza…"
                        disabled={aiPreferences.geminiMode === 'platform'}
                      />
                      <Button size="sm" variant="primary" onClick={() => void savePersonalGeminiKey()} disabled={aiPreferences.geminiMode === 'platform'}>
                        <KeyRound className="h-3.5 w-3.5" /> Save Locally
                      </Button>
                      {geminiKeyDraft && (
                        <Button size="sm" variant="ghost" onClick={() => { setGeminiKeyDraft(''); clearLocalApiKey('gemini'); toast('Gemini key removed from device'); void refreshAiStatus(); }}>
                          Clear
                        </Button>
                      )}
                    </div>
                  )}
                </Field>
              </div>
              <p className="flex items-center gap-1.5 text-[11px] text-success">
                <ShieldCheck className="h-3.5 w-3.5" /> Zero shared server keys are used. Your personal key stays isolated in this browser&apos;s device vault.
              </p>
            </div>
          )}

          {/* Phase 2 Provider Stub Notice */}
          {!activeAdapter.implemented && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-warning" />
                <span><strong>{activeAdapter.label}</strong> adapter interface is prepared for Phase 2 and not active yet.</span>
              </div>
              <Button size="sm" variant="secondary" onClick={() => void updateAiPreferences({ activeProvider: 'ollama' })}>
                Switch back to Ollama (Default)
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Export / Import / Backup / Restore */}
      <Card>
        <CardHeader title="Data Backup & Portability" subtitle="Offline IndexedDB cache synced with Firestore — export or restore portable JSON anytime." action={<Database className="h-4 w-4 text-primary" />} />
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
              <p className="text-xs text-muted">Download a portable JSON snapshot of all jobs, interviews, prep workspaces, resumes, and synced AI preferences (API keys are never exported).</p>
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
        <CardHeader title="Demo Mode & Reset" subtitle="Load realistic sample data for presentations, or clear your active workspace." />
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
            <Trash2 className="h-4 w-4" /> Reset Workspace Data
          </Button>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={confirmClearAll}
        onClose={() => setConfirmClearAll(false)}
        title="Reset active workspace data?"
        message="This deletes all saved jobs (including their Interview Workspaces), resumes, interviews, and tasks in the current workspace. Export a backup first if needed."
        confirmLabel="Reset Everything"
        onConfirm={async () => { await clearAll(); toast('Workspace reset'); }}
      />
    </div>
  );
}
