import {
  Activity as ActivityIcon, ArrowUpRight, Briefcase, CalendarCheck, CheckCircle2, Clock, FileText, ListChecks, Plus, Sparkles, TrendingUp, Trophy,
} from 'lucide-react';
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, AreaChart, Area } from 'recharts';
import { activityTimeline, computeFunnel, followUpsPending, resumeStats, statusCounts, tasksDue } from '@/lib/analytics';
import { go, goToWorkspace } from '@/lib/router';
import { JOB_STATUSES } from '@/lib/types';
import { formatDate, relativeTime, todayKey } from '@/lib/utils';
import { useStore } from '@/store/useStore';
import { Badge, STATUS_COLOR } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Stat } from '@/components/ui/misc';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgb(var(--card))',
  borderColor: 'rgb(var(--border))',
  borderRadius: 12,
  fontSize: 12,
  color: 'rgb(var(--foreground))',
};

export function DashboardPage({ onAddJob }: { onAddJob: () => void }) {
  const { jobs, resumes, interviews, tasks, activities, loadDemo, toast } = useStore();
  const counts = statusCounts(jobs);
  const funnel = computeFunnel(jobs, interviews);
  const rStats = resumeStats(resumes.filter((r) => !r.archived), jobs, interviews);
  const timeline = activityTimeline(activities, 14);
  const due = tasksDue(tasks);
  const pendingFollowUps = followUpsPending(jobs, tasks);
  const today = todayKey();

  const upcomingInterviews = interviews
    .filter((i) => i.status === 'Scheduled' && (!i.date || i.date >= today))
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
    .slice(0, 5);

  const funnelData = [
    { stage: 'Saved', value: funnel.saved, fill: '#94A3B8' },
    { stage: 'Applied', value: funnel.applied, fill: '#6366F1' },
    { stage: 'Interview', value: funnel.interviews, fill: '#8B5CF6' },
    { stage: 'Offer', value: funnel.offers, fill: '#10B981' },
  ];

  const statusData = JOB_STATUSES.map((s) => ({ name: s, value: counts[s], color: STATUS_COLOR[s] })).filter((d) => d.value > 0);

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader
        title="Career Command Center"
        subtitle="Real-time overview of your LinkedIn job search, resume performance, and upcoming interviews."
        actions={
          <>
            {jobs.length === 0 && (
              <Button
                variant="secondary"
                onClick={async () => {
                  await loadDemo();
                  toast('Demo workspace loaded');
                }}
              >
                <Sparkles className="h-4 w-4 text-primary" /> Load Demo Data
              </Button>
            )}
            <Button variant="primary" onClick={onAddJob}>
              <Plus className="h-4 w-4" /> Add Job
            </Button>
          </>
        }
      />

      {/* Primary KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total Applications" value={funnel.applied} hint={`${funnel.saved} saved · ${counts.Wishlist} in wishlist`} icon={<Briefcase className="h-4 w-4" />} accent="#6366F1" />
        <Stat label="Interviews" value={counts.Interview} hint={`${funnel.interviewRate}% interview rate (${funnel.interviews} reached)`} icon={<CalendarCheck className="h-4 w-4" />} accent="#8B5CF6" />
        <Stat label="Offers" value={counts.Offer} hint={`${funnel.offerRate}% offer rate · ${funnel.responseRate}% response`} icon={<Trophy className="h-4 w-4" />} accent="#10B981" />
        <Stat label="Follow-Ups & Tasks Due" value={pendingFollowUps} hint={`${due} task${due === 1 ? '' : 's'} due · ${counts.Rejected} rejected`} icon={<ListChecks className="h-4 w-4" />} accent="#F59E0B" />
      </div>

      {/* Status breakdown strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {JOB_STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => go('kanban')}
            className="surface flex items-center justify-between px-4 py-3 text-left transition-colors hover:border-primary/40"
          >
            <div>
              <p className="text-[11px] font-medium text-muted">{s}</p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums">{counts[s]}</p>
            </div>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[s] }} />
          </button>
        ))}
      </div>

      {/* Charts row 1: Application Funnel + Status Distribution */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Application Funnel"
            subtitle={`Response ${funnel.responseRate}% · Interview ${funnel.interviewConversion}% · Offer ${funnel.offerConversion}%`}
            action={
              <Button variant="ghost" size="sm" onClick={() => go('analytics')}>
                Full Analytics <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
          <CardBody className="h-64 pt-3">
            {jobs.length === 0 ? (
              <EmptyState icon={<TrendingUp className="h-5 w-5" />} title="No funnel data yet" hint="Save jobs or load demo data to visualize your pipeline." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={funnelData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <XAxis dataKey="stage" tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgb(var(--foreground) / 0.04)' }} />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>
                    {funnelData.map((entry) => (
                      <Cell key={entry.stage} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Status Distribution" subtitle="Current breakdown across stages" />
          <CardBody className="flex h-64 flex-col items-center justify-center pt-2">
            {statusData.length === 0 ? (
              <p className="text-xs text-muted">No jobs tracked yet.</p>
            ) : (
              <>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={46} outerRadius={70} paddingAngle={3}>
                        {statusData.map((d) => (
                          <Cell key={d.name} fill={d.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-muted">
                  {statusData.map((d) => (
                    <span key={d.name} className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: d.color }} />
                      {d.name} ({d.value})
                    </span>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Charts row 2: Activity Timeline + Resume Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Activity Timeline (14 Days)" subtitle="Daily job-search actions recorded locally" />
          <CardBody className="h-56 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={timeline} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="acc-area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} interval={2} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Area type="monotone" dataKey="count" stroke="#6366F1" strokeWidth={2} fill="url(#acc-area)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Resume Performance"
            subtitle="Applications, interviews & offers per resume"
            action={
              <Button variant="ghost" size="sm" onClick={() => go('resumes')}>
                Manage <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
          <CardBody className="h-56 pt-3">
            {rStats.length === 0 ? (
              <EmptyState icon={<FileText className="h-5 w-5" />} title="No resumes added" hint="Add resume versions to measure which one converts best." action={<Button size="sm" onClick={() => go('resumes')}>Add resume</Button>} />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rStats} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                  <XAxis dataKey="name" tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="applications" name="Applications" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="interviews" name="Interviews" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="offers" name="Offers" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Bottom row: Upcoming Interviews + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Upcoming Interviews"
            subtitle={`${upcomingInterviews.length} scheduled`}
            action={
              <Button variant="ghost" size="sm" onClick={() => go('interviews')}>
                View all <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            }
          />
          <CardBody className="space-y-2.5 pt-3">
            {upcomingInterviews.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">No upcoming interviews scheduled.</p>
            ) : (
              upcomingInterviews.map((iv) => (
                <div key={iv.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-elevated/50 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{iv.company} — {iv.role}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                      <Badge tone="violet">{iv.round}</Badge>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" /> {formatDate(iv.date, { month: 'short', day: 'numeric' })} {iv.time}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {iv.meetingLink && (
                      <Button size="sm" variant="secondary" onClick={() => window.open(iv.meetingLink, '_blank', 'noopener,noreferrer')}>
                        Join
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => (iv.jobId ? goToWorkspace(iv.jobId) : go('prep'))}>Workspace</Button>
                  </div>
                </div>
              ))
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Recent Activity" subtitle="Latest milestones stored locally" action={<ActivityIcon className="h-4 w-4 text-muted" />} />
          <CardBody className="space-y-2 pt-3">
            {activities.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted">Your job-search activity feed will appear here.</p>
            ) : (
              activities.slice(0, 7).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-sm hover:bg-foreground/[0.03]">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    <span className="truncate">{a.message}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">{relativeTime(a.at)}</span>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
