import { Brain, Calendar, CalendarCheck, Clock, ExternalLink, Plus, Trash2, Video } from 'lucide-react';
import { useState } from 'react';
import { go, goToWorkspace } from '@/lib/router';
import { INTERVIEW_MODES, INTERVIEW_OUTCOMES, INTERVIEW_ROUNDS, INTERVIEW_STATUSES, type Interview } from '@/lib/types';
import { formatDate, normalizeUrl, todayKey } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, EmptyState, PageHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Tabs } from '@/components/ui/misc';

type Form = Omit<Interview, 'id'>;
const emptyForm = (): Form => ({
  jobId: null, company: '', role: '', round: 'Technical 1', date: todayKey(), time: '10:00', mode: 'Video', meetingLink: '', status: 'Scheduled', outcome: 'Pending', notes: '',
});

const statusTone = (s: Interview['status']) => (s === 'Completed' ? 'success' : s === 'Cancelled' ? 'danger' : s === 'Rescheduled' ? 'warning' : 'primary');
const outcomeTone = (o: Interview['outcome']) => (o === 'Offer' || o === 'Passed' ? 'success' : o === 'Failed' ? 'danger' : 'neutral');

export function InterviewsPage() {
  const { interviews, jobs, addInterview, updateInterview, deleteInterview, ensureWorkspace, toast } = useStore();
  const [tab, setTab] = useState<'upcoming' | 'completed' | 'all'>('upcoming');
  const [editing, setEditing] = useState<Interview | null>(null);
  const [creating, setCreating] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Interview | null>(null);
  const [f, setF] = useState<Form>(emptyForm());
  const [err, setErr] = useState('');

  const today = todayKey();
  const filtered = interviews
    .filter((i) => {
      if (tab === 'upcoming') return (i.status === 'Scheduled' || i.status === 'Rescheduled') && (!i.date || i.date >= today);
      if (tab === 'completed') return i.status === 'Completed' || i.status === 'Cancelled' || (i.date && i.date < today);
      return true;
    })
    .sort((a, b) => (tab === 'upcoming' ? `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`) : `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`)));

  function openNew() { setF(emptyForm()); setErr(''); setCreating(true); }
  function openEdit(iv: Interview) { const { id: _, ...rest } = iv; setF(rest); setErr(''); setEditing(iv); }

  function pickJob(jobId: string) {
    const j = jobs.find((x) => x.id === jobId);
    setF((p) => ({ ...p, jobId: jobId || null, company: j?.company ?? p.company, role: j?.role ?? p.role }));
  }

  function save() {
    if (!f.company.trim() || !f.role.trim()) { setErr('Company and Role are required.'); return; }
    const link = f.meetingLink.trim() ? normalizeUrl(f.meetingLink) : '';
    if (f.meetingLink.trim() && !link) { setErr('Meeting link must be a valid URL.'); return; }
    const payload = { ...f, company: f.company.trim(), role: f.role.trim(), meetingLink: link };
    if (editing) { updateInterview(editing.id, payload); toast('Interview updated'); setEditing(null); }
    else { addInterview(payload); toast('Interview scheduled'); setCreating(false); }
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Interview Tracker"
        subtitle="Track interview rounds, meeting links, outcomes, and preparation notes."
        actions={<Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" /> Schedule Interview</Button>}
      />

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { id: 'upcoming', label: 'Upcoming', count: interviews.filter((i) => (i.status === 'Scheduled' || i.status === 'Rescheduled') && (!i.date || i.date >= today)).length },
          { id: 'completed', label: 'Past & Completed', count: interviews.filter((i) => i.status === 'Completed' || i.status === 'Cancelled' || (i.date && i.date < today)).length },
          { id: 'all', label: 'All Rounds', count: interviews.length },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState icon={<CalendarCheck className="h-6 w-6" />} title="No interviews in this view" hint="Schedule an interview round to link it with a job and track progress." action={<Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" /> Schedule Interview</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((iv) => (
            <Card key={iv.id} className="cursor-pointer transition-colors hover:border-primary/40" onClick={() => openEdit(iv)}>
              <CardBody className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold">{iv.company}</h3>
                    <p className="truncate text-xs text-muted">{iv.role}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    <Badge tone="violet">{iv.round}</Badge>
                    <Badge tone={statusTone(iv.status)}>{iv.status}</Badge>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1"><Calendar className="h-3.5 w-3.5" /> {formatDate(iv.date)}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {iv.time || 'TBD'}</span>
                  <span className="inline-flex items-center gap-1"><Video className="h-3.5 w-3.5" /> {iv.mode}</span>
                  <Badge tone={outcomeTone(iv.outcome)}>Outcome: {iv.outcome}</Badge>
                </div>
                {iv.notes && <p className="line-clamp-2 text-xs text-muted">{iv.notes}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        const targetJobId = iv.jobId ?? jobs.find((j) => j.company.toLowerCase() === iv.company.toLowerCase())?.id ?? null;
                        if (targetJobId) {
                          ensureWorkspace(targetJobId);
                          goToWorkspace(targetJobId);
                        } else {
                          go('prep');
                        }
                      }}
                    >
                      <Brain className="h-3.5 w-3.5" /> Open Interview Workspace
                    </Button>
                    {iv.meetingLink && (
                      <Button size="sm" variant="secondary" onClick={() => window.open(iv.meetingLink, '_blank', 'noopener,noreferrer')}>
                        <ExternalLink className="h-3.5 w-3.5" /> Join Meeting
                      </Button>
                    )}
                  </div>
                  <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setConfirmDel(iv)} aria-label="Delete interview">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={creating || !!editing}
        onClose={() => { setCreating(false); setEditing(null); }}
        title={editing ? 'Edit interview' : 'Schedule interview'}
        footer={
          <>
            <Button variant="ghost" onClick={() => { setCreating(false); setEditing(null); }}>Cancel</Button>
            <Button variant="primary" onClick={save}>{editing ? 'Save changes' : 'Save interview'}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Link to tracked job (optional)" className="sm:col-span-2">
            {(id) => (
              <Select id={id} value={f.jobId ?? ''} onChange={(e) => pickJob(e.target.value)}>
                <option value="">None (enter company &amp; role manually)</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.company} — {j.role} ({j.status})</option>)}
              </Select>
            )}
          </Field>
          <Field label="Company *">{(id) => <Input id={id} value={f.company} onChange={(e) => setF((p) => ({ ...p, company: e.target.value }))} placeholder="Microsoft" />}</Field>
          <Field label="Role *">{(id) => <Input id={id} value={f.role} onChange={(e) => setF((p) => ({ ...p, role: e.target.value }))} placeholder="Senior QA Engineer" />}</Field>
          <Field label="Interview round">{(id) => <Select id={id} value={f.round} onChange={(e) => setF((p) => ({ ...p, round: e.target.value as Form['round'] }))}>{INTERVIEW_ROUNDS.map((r) => <option key={r}>{r}</option>)}</Select>}</Field>
          <Field label="Mode">{(id) => <Select id={id} value={f.mode} onChange={(e) => setF((p) => ({ ...p, mode: e.target.value as Form['mode'] }))}>{INTERVIEW_MODES.map((m) => <option key={m}>{m}</option>)}</Select>}</Field>
          <Field label="Date">{(id) => <Input id={id} type="date" value={f.date} onChange={(e) => setF((p) => ({ ...p, date: e.target.value }))} />}</Field>
          <Field label="Time">{(id) => <Input id={id} type="time" value={f.time} onChange={(e) => setF((p) => ({ ...p, time: e.target.value }))} />}</Field>
          <Field label="Status">{(id) => <Select id={id} value={f.status} onChange={(e) => setF((p) => ({ ...p, status: e.target.value as Form['status'] }))}>{INTERVIEW_STATUSES.map((s) => <option key={s}>{s}</option>)}</Select>}</Field>
          <Field label="Outcome">{(id) => <Select id={id} value={f.outcome} onChange={(e) => setF((p) => ({ ...p, outcome: e.target.value as Form['outcome'] }))}>{INTERVIEW_OUTCOMES.map((o) => <option key={o}>{o}</option>)}</Select>}</Field>
          <Field label="Meeting link" className="sm:col-span-2">{(id) => <Input id={id} value={f.meetingLink} onChange={(e) => setF((p) => ({ ...p, meetingLink: e.target.value }))} placeholder="https://meet.google.com/…" />}</Field>
          <Field label="Notes" className="sm:col-span-2">{(id) => <Textarea id={id} value={f.notes} onChange={(e) => setF((p) => ({ ...p, notes: e.target.value }))} placeholder="Interviewers, focus areas, questions to ask…" />}</Field>
        </div>
        {err && <p className="mt-3 text-xs text-danger" role="alert">{err}</p>}
      </Dialog>

      <ConfirmDialog open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Delete interview?" message="This interview record will be permanently removed." onConfirm={() => { if (confirmDel) { deleteInterview(confirmDel.id); toast('Interview deleted'); } }} />
    </div>
  );
}
