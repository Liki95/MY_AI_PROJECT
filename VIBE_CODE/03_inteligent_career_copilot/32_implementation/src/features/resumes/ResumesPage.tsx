import {
  Archive, BarChart3, Brain, Briefcase, Check, Download, ExternalLink, FilePlus2, FileText, GitBranch, Layers, Link2, Pencil, Plus, RotateCcw, Save, Star, Trash2, Upload,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { jobResumeVersionRows, resumeStats } from '@/lib/analytics';
import { suggestVersionName } from '@/lib/resumeVersion';
import { goToResumeWorkspace, goToWorkspace } from '@/lib/router';
import type { Job, Resume } from '@/lib/types';
import { formatBytes, formatDate } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Tabs } from '@/components/ui/misc';

type ResumeTab = 'library' | 'workspace' | 'analytics';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgb(var(--card))',
  borderColor: 'rgb(var(--border))',
  borderRadius: 12,
  fontSize: 12,
  color: 'rgb(var(--foreground))',
};

const parseTags = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export function ResumesPage({ selectedJobId }: { selectedJobId?: string | null }) {
  const {
    resumes, jobs, interviews, addResume, updateResume, setDefaultResume, deleteResume, assignResume,
    createJobResumeVersion, updateJobResumeVersion, deleteJobResumeVersion, downloadResumeFile, ensureWorkspace, toast,
  } = useStore();

  const [tab, setTab] = useState<ResumeTab>(selectedJobId ? 'workspace' : 'library');
  const [showArchived, setShowArchived] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Resume | null>(null);
  const [assigning, setAssigning] = useState<Resume | null>(null);
  const [confirmDel, setConfirmDel] = useState<Resume | null>(null);
  const [confirmDelVersion, setConfirmDelVersion] = useState<Job | null>(null);

  // Master Resume Add/Edit form state
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [selectedJobIds, setSelectedJobIds] = useState<string[]>([]);

  // Quick "Create Job Version" dialog from Resume Library
  const [versionSource, setVersionSource] = useState<Resume | null>(null);
  const [versionTargetJobId, setVersionTargetJobId] = useState('');

  // Job Resume Workspace state
  const orderedJobs = useMemo(
    () => [...jobs].sort((a, b) => Number(Boolean(b.resumeVersion)) - Number(Boolean(a.resumeVersion)) || b.updatedAt.localeCompare(a.updatedAt)),
    [jobs],
  );
  const [activeJobId, setActiveJobId] = useState<string>(selectedJobId ?? orderedJobs[0]?.id ?? '');

  useEffect(() => {
    if (selectedJobId) {
      setActiveJobId(selectedJobId);
      setTab('workspace');
    } else if (!activeJobId && orderedJobs[0]) {
      setActiveJobId(orderedJobs[0].id);
    }
  }, [selectedJobId, orderedJobs, activeJobId]);

  const activeJob = useMemo(() => jobs.find((j) => j.id === activeJobId) ?? orderedJobs[0] ?? null, [jobs, activeJobId, orderedJobs]);

  // Editable draft for the active job's Resume Workspace
  const [wsParentId, setWsParentId] = useState('');
  const [wsVersionName, setWsVersionName] = useState('');
  const [wsEmphasize, setWsEmphasize] = useState('');
  const [wsReduce, setWsReduce] = useState('');
  const [wsNotes, setWsNotes] = useState('');
  const [wsText, setWsText] = useState('');
  const [wsFile, setWsFile] = useState<File | null>(null);

  useEffect(() => {
    if (!activeJob) return;
    const v = activeJob.resumeVersion;
    const defaultMasterId = resumes.find((r) => r.isDefault && !r.archived)?.id ?? resumes[0]?.id ?? '';
    setWsParentId(v?.parentResumeId ?? activeJob.resumeId ?? defaultMasterId);
    setWsVersionName(v?.versionName ?? suggestVersionName(activeJob.company, activeJob.role));
    setWsEmphasize(v?.emphasize.join(', ') ?? '');
    setWsReduce(v?.reduceEmphasis.join(', ') ?? '');
    setWsNotes(v?.notes ?? '');
    setWsText(v?.text ?? resumes.find((r) => r.id === (v?.parentResumeId ?? activeJob.resumeId))?.text ?? '');
    setWsFile(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeJob?.id, activeJob?.resumeVersion?.id, activeJob?.resumeVersion?.updatedAt]);

  const rStats = useMemo(() => resumeStats(resumes, jobs, interviews), [resumes, jobs, interviews]);
  const statsMap = useMemo(() => new Map(rStats.map((s) => [s.id, s])), [rStats]);
  const versionRows = useMemo(() => jobResumeVersionRows(jobs, resumes), [jobs, resumes]);
  const visible = resumes.filter((r) => (showArchived ? true : !r.archived));
  const activeMasters = resumes.filter((r) => !r.archived);

  function openAdd() {
    setName(''); setText(''); setFile(null); setAdding(true);
  }
  function openEdit(r: Resume) {
    setName(r.name); setText(r.text); setFile(null); setEditing(r);
  }
  function openAssign(r: Resume) {
    setSelectedJobIds(jobs.filter((j) => j.resumeId === r.id).map((j) => j.id));
    setAssigning(r);
  }
  function openCreateVersionFromMaster(r: Resume) {
    setVersionSource(r);
    const firstWithout = jobs.find((j) => !j.resumeVersion) ?? jobs[0];
    setVersionTargetJobId(firstWithout?.id ?? '');
  }

  async function saveNew() {
    if (!name.trim() && !file) return;
    await addResume({ name: name.trim(), file, text });
    toast('Master resume added to library');
    setAdding(false);
  }

  async function saveEdit() {
    if (!editing || !name.trim()) return;
    const patch: Partial<Resume> = { name: name.trim(), text };
    if (file) {
      patch.file = file;
      patch.fileName = file.name;
      patch.fileType = file.type;
      patch.fileSize = file.size;
      if (!text.trim() && (file.type.startsWith('text/') || /\.(txt|md)$/i.test(file.name))) {
        patch.text = (await file.text()).slice(0, 50_000);
      }
    }
    await updateResume(editing.id, patch);
    toast('Master resume updated');
    setEditing(null);
  }

  function saveAssign() {
    if (!assigning) return;
    assignResume(assigning.id, selectedJobIds);
    toast(`Assigned "${assigning.name}" to ${selectedJobIds.length} job${selectedJobIds.length === 1 ? '' : 's'}`);
    setAssigning(null);
  }

  async function confirmQuickCreateVersion() {
    if (!versionSource || !versionTargetJobId) return;
    const created = await createJobResumeVersion(versionTargetJobId, { parentResumeId: versionSource.id });
    if (created) {
      toast(`Created "${created.versionName}"`);
      setActiveJobId(versionTargetJobId);
      setTab('workspace');
      goToResumeWorkspace(versionTargetJobId);
    }
    setVersionSource(null);
  }

  async function saveJobResumeWorkspace() {
    if (!activeJob) return;
    if (activeJob.resumeVersion) {
      await updateJobResumeVersion(activeJob.id, {
        versionName: wsVersionName.trim() || suggestVersionName(activeJob.company, activeJob.role),
        parentResumeId: wsParentId || null,
        emphasize: parseTags(wsEmphasize),
        reduceEmphasis: parseTags(wsReduce),
        notes: wsNotes,
        text: wsText,
        ...(wsFile ? { file: wsFile } : {}),
      });
      toast(`Saved resume version for ${activeJob.company}`);
    } else {
      const created = await createJobResumeVersion(activeJob.id, {
        parentResumeId: wsParentId || null,
        versionName: wsVersionName.trim() || suggestVersionName(activeJob.company, activeJob.role),
        emphasize: parseTags(wsEmphasize),
        reduceEmphasis: parseTags(wsReduce),
        notes: wsNotes,
        text: wsText,
        file: wsFile,
      });
      if (created) toast(`Created "${created.versionName}" for ${activeJob.company}`);
    }
    setWsFile(null);
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Resume Manager"
        subtitle="Maintain reusable master resumes in your Resume Library, tailor Job-Specific Resume Versions, and track conversion analytics."
        actions={
          <>
            {tab === 'library' && (
              <Button variant="secondary" onClick={() => setShowArchived((v) => !v)}>
                <Archive className="h-4 w-4" /> {showArchived ? 'Hide archived' : `Show archived (${resumes.filter((r) => r.archived).length})`}
              </Button>
            )}
            <Button variant="primary" onClick={openAdd}><Plus className="h-4 w-4" /> Upload Master Resume</Button>
          </>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'library', label: 'Resume Library', icon: <Layers className="h-4 w-4" />, count: activeMasters.length },
          { id: 'workspace', label: 'Job Resume Workspace', icon: <GitBranch className="h-4 w-4" />, count: versionRows.length },
          { id: 'analytics', label: 'Resume Analytics', icon: <BarChart3 className="h-4 w-4" /> },
        ]}
      />

      {/* TAB 1: RESUME LIBRARY (Master Resumes) */}
      {tab === 'library' && (
        visible.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No master resumes in your library yet"
            hint="Add reusable master resumes (e.g. QA Lead Master Resume, Playwright Automation Resume) and branch job-specific versions from them."
            action={<Button variant="primary" onClick={openAdd}><Plus className="h-4 w-4" /> Add your first master resume</Button>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((r) => {
              const st = statsMap.get(r.id) ?? { applications: 0, interviews: 0, offers: 0, rejections: 0, interviewRate: 0, offerPct: 0, offerConversion: 0, customVersions: 0 };
              return (
                <Card key={r.id} className="flex flex-col justify-between">
                  <CardBody className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="truncate text-base font-semibold">{r.name}</h3>
                          {r.isDefault && <Badge tone="primary"><Star className="h-3 w-3" /> Default</Badge>}
                          {r.archived && <Badge tone="neutral">Archived</Badge>}
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          Added {formatDate(r.createdAt)}
                          {r.fileName ? ` · ${r.fileName} (${formatBytes(r.fileSize)})` : r.text ? ' · Plain text stored' : ' · Metadata only'}
                          {st.customVersions > 0 && ` · ${st.customVersions} job version${st.customVersions === 1 ? '' : 's'}`}
                        </p>
                      </div>
                    </div>

                    {/* Per-master effectiveness metrics */}
                    <div className="grid grid-cols-4 gap-2 rounded-xl border border-border bg-elevated/60 p-3 text-center">
                      <div><p className="text-base font-semibold tabular-nums">{st.applications}</p><p className="text-[10px] text-muted">Applied</p></div>
                      <div><p className="text-base font-semibold tabular-nums text-violet-400">{st.interviews}</p><p className="text-[10px] text-muted">Interviews</p></div>
                      <div><p className="text-base font-semibold tabular-nums text-primary">{st.interviewRate}%</p><p className="text-[10px] text-muted">Interview %</p></div>
                      <div><p className="text-base font-semibold tabular-nums text-success">{st.offers}</p><p className="text-[10px] text-muted">Offers</p></div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {!r.archived && jobs.length > 0 && (
                        <Button size="sm" variant="primary" onClick={() => openCreateVersionFromMaster(r)}>
                          <FilePlus2 className="h-3.5 w-3.5" /> Create Job Version
                        </Button>
                      )}
                      {!r.isDefault && !r.archived && (
                        <Button size="sm" variant="secondary" onClick={() => { setDefaultResume(r.id); toast(`"${r.name}" set as default`); }}>
                          <Star className="h-3.5 w-3.5" /> Set Default
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => openAssign(r)}><Link2 className="h-3.5 w-3.5" /> Assign Jobs</Button>
                      <Button size="sm" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /> Rename / Text</Button>
                      {(r.file || r.fileRef) && (
                        <Button size="sm" variant="ghost" onClick={() => void downloadResumeFile(r.fileRef, r.file, r.fileName || `${r.name}.pdf`)}>
                          <Download className="h-3.5 w-3.5" /> File
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => { void updateResume(r.id, { archived: !r.archived, isDefault: r.archived ? r.isDefault : false }); toast(r.archived ? 'Resume restored' : 'Resume archived'); }}
                      >
                        {r.archived ? <><RotateCcw className="h-3.5 w-3.5" /> Restore</> : <><Archive className="h-3.5 w-3.5" /> Archive</>}
                      </Button>
                      <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setConfirmDel(r)} aria-label={`Delete ${r.name}`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        )
      )}

      {/* TAB 2: JOB RESUME WORKSPACE (Job-Specific Resume Versions + Customization Notes) */}
      {tab === 'workspace' && (
        jobs.length === 0 ? (
          <EmptyState
            icon={<Briefcase className="h-6 w-6" />}
            title="No jobs saved yet"
            hint="Save a LinkedIn job first, then tailor a Job-Specific Resume Version for that application."
          />
        ) : (
          <div className="space-y-6">
            {activeJob && (
              <Card>
                <CardHeader
                  title={
                    <span className="flex flex-wrap items-center gap-2">
                      <span>Job Resume Workspace — {activeJob.company}</span>
                      <StatusBadge status={activeJob.status} />
                      {activeJob.resumeVersion ? <Badge tone="primary">Tailored Version</Badge> : <Badge tone="neutral">Using Master Resume</Badge>}
                    </span>
                  }
                  subtitle={`${activeJob.role}${activeJob.location ? ` · ${activeJob.location}` : ''}`}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        className="w-auto min-w-[220px]"
                        aria-label="Select job for resume workspace"
                        value={activeJob.id}
                        onChange={(e) => { setActiveJobId(e.target.value); goToResumeWorkspace(e.target.value); }}
                      >
                        {orderedJobs.map((j) => (
                          <option key={j.id} value={j.id}>
                            {j.company} — {j.role} {j.resumeVersion ? '✓ Custom' : ''}
                          </option>
                        ))}
                      </Select>
                      {activeJob.url && (
                        <Button size="sm" variant="secondary" onClick={() => window.open(activeJob.url, '_blank', 'noopener,noreferrer')}>
                          <ExternalLink className="h-3.5 w-3.5" /> LinkedIn
                        </Button>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => { ensureWorkspace(activeJob.id); goToWorkspace(activeJob.id); }}>
                        <Brain className="h-3.5 w-3.5" /> Interview Workspace
                      </Button>
                    </div>
                  }
                />
                <CardBody className="space-y-4 pt-3">
                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Base / Parent Master Resume">
                      {(id) => (
                        <Select
                          id={id}
                          value={wsParentId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setWsParentId(nextId);
                            if (!activeJob.resumeVersion) {
                              const parent = resumes.find((r) => r.id === nextId);
                              if (parent?.text && !wsText.trim()) setWsText(parent.text);
                            }
                          }}
                        >
                          <option value="">Standalone (no master resume)</option>
                          {resumes.filter((r) => !r.archived || r.id === wsParentId).map((r) => (
                            <option key={r.id} value={r.id}>{r.name}{r.isDefault ? ' (default)' : ''}</option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label="Job-Specific Resume Version Name">
                      {(id) => <Input id={id} value={wsVersionName} onChange={(e) => setWsVersionName(e.target.value)} placeholder={suggestVersionName(activeJob.company, activeJob.role)} />}
                    </Field>
                    <Field label="Emphasize (comma-separated)" hint="Skills & experience to highlight for this role (e.g. Playwright, API Testing, CI/CD)">
                      {(id) => <Input id={id} value={wsEmphasize} onChange={(e) => setWsEmphasize(e.target.value)} placeholder="Playwright, API Testing, CI/CD, Automation Framework Design" />}
                    </Field>
                    <Field label="Reduce Emphasis (comma-separated)" hint="Topics to de-emphasize for this application (e.g. Manual Testing)">
                      {(id) => <Input id={id} value={wsReduce} onChange={(e) => setWsReduce(e.target.value)} placeholder="Manual Testing" />}
                    </Field>
                  </div>

                  {(parseTags(wsEmphasize).length > 0 || parseTags(wsReduce).length > 0) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {parseTags(wsEmphasize).map((t) => <Badge key={`e-${t}`} tone="success">+ {t}</Badge>)}
                      {parseTags(wsReduce).map((t) => <Badge key={`r-${t}`} tone="warning">− {t}</Badge>)}
                    </div>
                  )}

                  <Field label="Resume Customization Notes" hint="Record why you tailored this version, key bullet adjustments, and recruiter talking points.">
                    {(id) => <Textarea id={id} rows={3} value={wsNotes} onChange={(e) => setWsNotes(e.target.value)} placeholder="e.g. Highlighted Playwright parallelization (40% faster CI) and moved API contract testing to top bullet…" />}
                  </Field>

                  <div className="grid gap-4 md:grid-cols-2">
                    <Field label="Tailored Resume File (optional — PDF, DOCX, TXT, MD)">
                      {(id) => (
                        <div className="flex items-center gap-2">
                          <label htmlFor={id} className="flex flex-1 cursor-pointer items-center justify-between rounded-xl border border-dashed border-border bg-elevated/40 px-3.5 py-2.5 text-xs hover:border-primary/50">
                            <span className="flex items-center gap-2 truncate text-muted">
                              <Upload className="h-4 w-4 shrink-0" />
                              {wsFile ? `${wsFile.name} (${formatBytes(wsFile.size)})` : activeJob.resumeVersion?.fileName ? `Current: ${activeJob.resumeVersion.fileName}` : 'Upload tailored file…'}
                            </span>
                            <input id={id} type="file" accept=".pdf,.doc,.docx,.txt,.md" className="hidden" onChange={(e) => setWsFile(e.target.files?.[0] ?? null)} />
                          </label>
                          {(activeJob.resumeVersion?.file || activeJob.resumeVersion?.fileRef) && (
                            <Button size="sm" variant="secondary" onClick={() => void downloadResumeFile(activeJob.resumeVersion!.fileRef, activeJob.resumeVersion!.file, activeJob.resumeVersion!.fileName || `${activeJob.resumeVersion!.versionName}.pdf`)}>
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </Field>
                    <div className="flex items-end justify-end gap-2">
                      {activeJob.resumeVersion && (
                        <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => setConfirmDelVersion(activeJob)}>
                          <Trash2 className="h-4 w-4" /> Remove Custom Version
                        </Button>
                      )}
                      <Button variant="primary" onClick={() => void saveJobResumeWorkspace()}>
                        <Save className="h-4 w-4" /> {activeJob.resumeVersion ? 'Save Tailored Version' : 'Create & Attach Version'}
                      </Button>
                    </div>
                  </div>

                  <Field label="Tailored Resume Plain Text (used by AI Resume Match & Interview Workspace)" hint="Pre-filled from the parent master resume; customize freely without changing the master.">
                    {(id) => <Textarea id={id} rows={5} value={wsText} onChange={(e) => setWsText(e.target.value)} placeholder="Tailored summary, skills, and project highlights for this specific job…" />}
                  </Field>
                </CardBody>
              </Card>
            )}

            {/* Version History / Directory across all jobs */}
            <Card>
              <CardHeader
                title="Job-Specific Resume Versions"
                subtitle={`${versionRows.length} tailored version${versionRows.length === 1 ? '' : 's'} linked to job applications`}
              />
              <CardBody className="pt-2">
                {versionRows.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted">No job-specific resume versions created yet. Use the workspace above to create one for any job.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted">
                          <th className="py-2.5 pr-3 font-medium">Version Name</th>
                          <th className="py-2.5 pr-3 font-medium">Parent Resume</th>
                          <th className="py-2.5 pr-3 font-medium">Linked Job</th>
                          <th className="py-2.5 pr-3 font-medium">Date Created</th>
                          <th className="py-2.5 pr-3 font-medium">Notes</th>
                          <th className="py-2.5 text-right font-medium">Outcome</th>
                        </tr>
                      </thead>
                      <tbody>
                        {versionRows.map((row) => (
                          <tr
                            key={row.versionId}
                            onClick={() => { setActiveJobId(row.jobId); goToResumeWorkspace(row.jobId); }}
                            className={`cursor-pointer border-b border-border/50 transition-colors last:border-0 hover:bg-foreground/[0.03] ${activeJob?.id === row.jobId ? 'bg-primary/5' : ''}`}
                          >
                            <td className="py-2.5 pr-3 font-medium">
                              <span className="inline-flex items-center gap-1.5">
                                <GitBranch className="h-3.5 w-3.5 text-primary" />
                                {row.versionName}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-muted">{row.parentResumeName}</td>
                            <td className="py-2.5 pr-3">
                              <p className="font-medium">{row.company}</p>
                              <p className="text-xs text-muted">{row.role}</p>
                            </td>
                            <td className="py-2.5 pr-3 text-xs text-muted">{formatDate(row.createdAt)}</td>
                            <td className="max-w-xs truncate py-2.5 pr-3 text-xs text-muted" title={row.notes}>{row.notes || '—'}</td>
                            <td className="py-2.5 text-right"><StatusBadge status={row.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        )
      )}

      {/* TAB 3: RESUME ANALYTICS */}
      {tab === 'analytics' && (
        rStats.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-6 w-6" />}
            title="No resume analytics yet"
            hint="Add master resumes and link them (or job-specific versions) to applications to compare interview and offer rates."
            action={<Button variant="primary" onClick={openAdd}><Plus className="h-4 w-4" /> Add Master Resume</Button>}
          />
        ) : (
          <div className="space-y-6">
            <Card>
              <CardHeader title="Master Resume Effectiveness" subtitle="Includes direct applications and all derived Job-Specific Resume Versions" />
              <CardBody className="space-y-5 pt-3">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rStats} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="applications" name="Applications" fill="#6366F1" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="interviews" name="Interviews" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="offers" name="Offers" fill="#10B981" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="rejections" name="Rejections" fill="#EF4444" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2.5 font-medium">Master Resume</th>
                        <th className="py-2.5 text-right font-medium">Job Versions</th>
                        <th className="py-2.5 text-right font-medium">Applications</th>
                        <th className="py-2.5 text-right font-medium">Interviews</th>
                        <th className="py-2.5 text-right font-medium">Rejections</th>
                        <th className="py-2.5 text-right font-medium">Offers</th>
                        <th className="py-2.5 text-right font-medium">Interview Rate</th>
                        <th className="py-2.5 text-right font-medium">Offer Conv.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rStats.map((r) => (
                        <tr key={r.id} className="border-b border-border/50 last:border-0">
                          <td className="py-2.5 font-medium">{r.name}</td>
                          <td className="py-2.5 text-right tabular-nums text-muted">{r.customVersions}</td>
                          <td className="py-2.5 text-right tabular-nums">{r.applications}</td>
                          <td className="py-2.5 text-right tabular-nums text-violet-400">{r.interviews}</td>
                          <td className="py-2.5 text-right tabular-nums text-danger">{r.rejections}</td>
                          <td className="py-2.5 text-right tabular-nums text-success">{r.offers}</td>
                          <td className="py-2.5 text-right tabular-nums text-primary">{r.interviewRate}%</td>
                          <td className="py-2.5 text-right tabular-nums text-success">{r.offerConversion}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          </div>
        )
      )}

      {/* Add / Edit Master Resume Dialog */}
      <Dialog
        open={adding || !!editing}
        onClose={() => { setAdding(false); setEditing(null); }}
        title={editing ? 'Edit master resume' : 'Add master resume to library'}
        description="Master resumes are reusable across applications and serve as templates for Job-Specific Resume Versions."
        footer={
          <>
            <Button variant="ghost" onClick={() => { setAdding(false); setEditing(null); }}>Cancel</Button>
            <Button variant="primary" onClick={editing ? saveEdit : saveNew}>{editing ? 'Save changes' : 'Save to library'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Master resume name *">
            {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. QA Lead Master Resume / Playwright Automation Resume" />}
          </Field>
          <Field label="Attach file (optional — PDF, DOCX, TXT, MD)" hint="Stored locally in IndexedDB; .txt/.md files automatically populate text for AI Resume Match.">
            {(id) => (
              <label htmlFor={id} className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-border bg-elevated/40 px-4 py-3 text-sm hover:border-primary/50">
                <span className="flex items-center gap-2 text-muted"><Upload className="h-4 w-4" /> {file ? `${file.name} (${formatBytes(file.size)})` : editing?.fileName ? `Current: ${editing.fileName} (click to replace)` : 'Choose a file…'}</span>
                <input id={id} type="file" accept=".pdf,.doc,.docx,.txt,.md" className="hidden" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !name) setName(f.name.replace(/\.[^.]+$/, '')); }} />
              </label>
            )}
          </Field>
          <Field label="Resume text (optional — used for tailoring & AI Resume Match)" hint="Paste your master resume plain text here so job-specific versions inherit it automatically.">
            {(id) => <Textarea id={id} rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste resume summary, skills, and experience…" />}
          </Field>
        </div>
      </Dialog>

      {/* Quick Create Job-Specific Version from Master Resume */}
      <Dialog
        open={!!versionSource}
        onClose={() => setVersionSource(null)}
        title={`Create Job-Specific Version from "${versionSource?.name ?? ''}"`}
        description="Choose a job to branch a dedicated resume version with its own customization notes."
        footer={
          <>
            <Button variant="ghost" onClick={() => setVersionSource(null)}>Cancel</Button>
            <Button variant="primary" disabled={!versionTargetJobId} onClick={() => void confirmQuickCreateVersion()}>Create &amp; Customize</Button>
          </>
        }
      >
        <Field label="Target Job">
          {(id) => (
            <Select id={id} value={versionTargetJobId} onChange={(e) => setVersionTargetJobId(e.target.value)}>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.company} — {j.role} ({j.status}){j.resumeVersion ? ' [replaces existing version]' : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </Dialog>

      {/* Assign Master Resume to Jobs Dialog */}
      <Dialog
        open={!!assigning}
        onClose={() => setAssigning(null)}
        title={`Assign "${assigning?.name ?? ''}" to jobs`}
        description="Select which jobs use this master resume."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssigning(null)}>Cancel</Button>
            <Button variant="primary" onClick={saveAssign}>Save assignments</Button>
          </>
        }
      >
        {jobs.length === 0 ? (
          <p className="text-sm text-muted">No jobs saved yet. Add a job first.</p>
        ) : (
          <div className="space-y-2">
            {jobs.map((j) => {
              const checked = selectedJobIds.includes(j.id);
              return (
                <button
                  key={j.id}
                  type="button"
                  onClick={() => setSelectedJobIds((prev) => (checked ? prev.filter((x) => x !== j.id) : [...prev, j.id]))}
                  className="flex w-full items-center justify-between rounded-xl border border-border bg-elevated/50 px-3.5 py-2.5 text-left text-sm hover:border-primary/50"
                >
                  <div>
                    <p className="font-medium">{j.company} — {j.role}</p>
                    <p className="text-xs text-muted">{j.status}{j.resumeVersion ? ` · Custom: ${j.resumeVersion.versionName}` : ''}</p>
                  </div>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-md border ${checked ? 'border-primary bg-primary text-white' : 'border-border'}`}>
                    {checked && <Check className="h-3.5 w-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        title="Delete this master resume?"
        message="Jobs using this master resume will remain intact, and any Job-Specific Resume Versions already created will be preserved."
        onConfirm={() => { if (confirmDel) { deleteResume(confirmDel.id); toast('Master resume deleted'); } }}
      />

      <ConfirmDialog
        open={!!confirmDelVersion}
        onClose={() => setConfirmDelVersion(null)}
        title="Remove custom resume version?"
        message="This detaches the job-specific tailored version from this job. The parent master resume in your Resume Library is unaffected."
        onConfirm={() => { if (confirmDelVersion) { deleteJobResumeVersion(confirmDelVersion.id); toast('Custom resume version removed'); } }}
      />
    </div>
  );
}
