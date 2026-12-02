import { CheckCircle2, Circle, ListChecks, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { taskView, type TaskView } from '@/lib/analytics';
import { PRIORITIES, TASK_TYPES, type Task } from '@/lib/types';
import { cn, formatDate, todayKey } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, EmptyState, PageHeader } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Tabs } from '@/components/ui/misc';

type Form = { title: string; description: string; type: Task['type']; priority: Task['priority']; dueDate: string; jobId: string };
const empty = (): Form => ({ title: '', description: '', type: 'Follow-Up', priority: 'Medium', dueDate: todayKey(), jobId: '' });

export function TasksPage() {
  const { tasks, jobs, addTask, updateTask, toggleTask, deleteTask, toast } = useStore();
  const [view, setView] = useState<TaskView>('today');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [f, setF] = useState<Form>(empty());

  const today = todayKey();
  const byView = (v: TaskView) => tasks.filter((t) => taskView(t, today) === v);
  const visible = byView(view).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const jobLabel = (id: string | null) => { const j = jobs.find((x) => x.id === id); return j ? `${j.company} · ${j.role}` : null; };

  function openNew() { setEditing(null); setF(empty()); setOpen(true); }
  function openEdit(t: Task) {
    setEditing(t);
    setF({ title: t.title, description: t.description, type: t.type, priority: t.priority, dueDate: t.dueDate, jobId: t.jobId ?? '' });
    setOpen(true);
  }
  function save() {
    if (!f.title.trim()) return;
    if (editing) {
      updateTask(editing.id, { title: f.title.trim(), description: f.description, type: f.type, priority: f.priority, dueDate: f.dueDate, jobId: f.jobId || null });
      toast('Task updated');
    } else {
      addTask({ title: f.title.trim(), description: f.description, type: f.type, priority: f.priority, dueDate: f.dueDate, jobId: f.jobId || null });
      toast('Task added');
    }
    setOpen(false);
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <PageHeader
        title="Tasks & Follow-Ups"
        subtitle="Stay on top of recruiter follow-ups, interview prep tasks, and application deadlines."
        actions={<Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" /> New Task</Button>}
      />

      <Tabs
        value={view}
        onChange={setView}
        items={[
          { id: 'today', label: 'Today', count: byView('today').length },
          { id: 'overdue', label: 'Overdue', count: byView('overdue').length },
          { id: 'upcoming', label: 'Upcoming', count: byView('upcoming').length },
          { id: 'completed', label: 'Completed', count: byView('completed').length },
        ]}
      />

      {visible.length === 0 ? (
        <EmptyState icon={<ListChecks className="h-6 w-6" />} title={`No ${view} tasks`} hint="Create follow-up reminders or link tasks to any tracked job." action={<Button variant="primary" onClick={openNew}><Plus className="h-4 w-4" /> Add Task</Button>} />
      ) : (
        <Card>
          <CardBody className="divide-y divide-border p-0">
            {visible.map((t) => {
              const linked = jobLabel(t.jobId);
              const done = t.status === 'Done';
              return (
                <div key={t.id} className="flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-foreground/[0.02]">
                  <button onClick={() => toggleTask(t.id)} className="mt-0.5 text-muted hover:text-primary" aria-label={done ? 'Mark open' : 'Mark completed'}>
                    {done ? <CheckCircle2 className="h-5 w-5 text-success" /> : <Circle className="h-5 w-5" />}
                  </button>
                  <div className="min-w-0 flex-1 cursor-pointer" onClick={() => openEdit(t)}>
                    <p className={cn('text-sm font-medium', done && 'text-muted line-through')}>{t.title}</p>
                    {t.description && <p className="mt-0.5 text-xs text-muted">{t.description}</p>}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <Badge tone={t.priority === 'High' ? 'danger' : t.priority === 'Medium' ? 'warning' : 'neutral'}>{t.priority}</Badge>
                      <Badge tone="primary">{t.type}</Badge>
                      {t.dueDate && <span className={cn('text-muted', !done && t.dueDate < today && 'font-medium text-danger')}>Due {formatDate(t.dueDate, { month: 'short', day: 'numeric' })}</span>}
                      {linked && <Badge tone="info">{linked}</Badge>}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="text-muted hover:text-danger" onClick={() => { deleteTask(t.id); toast('Task deleted'); }} aria-label="Delete task">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </CardBody>
        </Card>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit task' : 'Create task'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={save}>{editing ? 'Save changes' : 'Add task'}</Button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title *" className="sm:col-span-2">{(id) => <Input id={id} value={f.title} onChange={(e) => setF((p) => ({ ...p, title: e.target.value }))} placeholder="Follow up with recruiter" />}</Field>
          <Field label="Task type">{(id) => <Select id={id} value={f.type} onChange={(e) => setF((p) => ({ ...p, type: e.target.value as Task['type'] }))}>{TASK_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>}</Field>
          <Field label="Priority">{(id) => <Select id={id} value={f.priority} onChange={(e) => setF((p) => ({ ...p, priority: e.target.value as Task['priority'] }))}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</Select>}</Field>
          <Field label="Due date">{(id) => <Input id={id} type="date" value={f.dueDate} onChange={(e) => setF((p) => ({ ...p, dueDate: e.target.value }))} />}</Field>
          <Field label="Linked job (optional)">
            {(id) => (
              <Select id={id} value={f.jobId} onChange={(e) => setF((p) => ({ ...p, jobId: e.target.value }))}>
                <option value="">None</option>
                {jobs.map((j) => <option key={j.id} value={j.id}>{j.company} — {j.role}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Description" className="sm:col-span-2">{(id) => <Textarea id={id} value={f.description} onChange={(e) => setF((p) => ({ ...p, description: e.target.value }))} placeholder="Context or checklist…" />}</Field>
        </div>
      </Dialog>
    </div>
  );
}
