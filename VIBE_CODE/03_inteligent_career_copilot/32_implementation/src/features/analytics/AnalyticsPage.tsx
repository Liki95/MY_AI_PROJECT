import { ArrowUpRight, BarChart3, Brain, Sparkles, TrendingUp, Trophy } from 'lucide-react';
import { Bar, BarChart, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { computeFunnel, monthlyPerformance, resumeStats, statusCounts, workspaceAnalytics } from '@/lib/analytics';
import { goToWorkspace } from '@/lib/router';
import { JOB_STATUSES } from '@/lib/types';
import { useStore } from '@/store/useStore';
import { STATUS_COLOR, StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui/card';
import { Progress, Stat } from '@/components/ui/misc';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgb(var(--card))',
  borderColor: 'rgb(var(--border))',
  borderRadius: 12,
  fontSize: 12,
  color: 'rgb(var(--foreground))',
};

export function AnalyticsPage() {
  const { jobs, resumes, interviews, loadDemo, toast } = useStore();
  const funnel = computeFunnel(jobs, interviews);
  const counts = statusCounts(jobs);
  const rStats = resumeStats(resumes, jobs, interviews);
  const monthly = monthlyPerformance(jobs, interviews, 6);
  const wsSummary = workspaceAnalytics(jobs);

  const funnelRows = [
    { stage: 'Wishlist / Saved', value: funnel.saved, color: '#94A3B8' },
    { stage: 'Applied', value: funnel.applied, color: '#6366F1' },
    { stage: 'Interview', value: funnel.interviews, color: '#8B5CF6' },
    { stage: 'Offer', value: funnel.offers, color: '#10B981' },
  ];
  const distData = JOB_STATUSES.map((s) => ({ name: s, value: counts[s], color: STATUS_COLOR[s] })).filter((d) => d.value > 0);

  if (jobs.length === 0) {
    return (
      <div className="space-y-6 animate-fade-in">
        <PageHeader title="Career Analytics" subtitle="Conversion rates, resume effectiveness, and monthly search trends." />
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No analytics data yet"
          hint="Track a few applications or load demo data to inspect conversion metrics and charts."
          action={<Button variant="primary" onClick={async () => { await loadDemo(); toast('Demo data loaded'); }}><Sparkles className="h-4 w-4" /> Load Demo Data</Button>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <PageHeader title="Career Analytics" subtitle="Funnel conversion, resume effectiveness, monthly trends, and status breakdown." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Application Rate" value={`${funnel.applicationRate}%`} hint={`${funnel.applied} applied of ${funnel.saved} saved`} icon={<TrendingUp className="h-4 w-4" />} accent="#6366F1" />
        <Stat label="Response Rate" value={`${funnel.responseRate}%`} hint="Interviews or feedback received" accent="#38BDF8" />
        <Stat label="Interview Conversion" value={`${funnel.interviewConversion}%`} hint={`${funnel.interviews} interviews from ${funnel.applied} applied`} accent="#8B5CF6" />
        <Stat label="Offer Conversion" value={`${funnel.offerConversion}%`} hint={`${funnel.offers} offer${funnel.offers === 1 ? '' : 's'} from ${funnel.interviews} interviewed`} icon={<Trophy className="h-4 w-4" />} accent="#10B981" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Application Funnel" subtitle="Wishlist → Applied → Interview → Offer" />
          <CardBody className="h-72 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelRows} layout="vertical" margin={{ top: 8, right: 24, left: 24, bottom: 8 }}>
                <XAxis type="number" allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="stage" width={110} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={32}>
                  {funnelRows.map((e) => <Cell key={e.stage} fill={e.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Monthly Performance (6 Months)" subtitle="Applications, interviews, and offers by month" />
          <CardBody className="h-72 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthly} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <XAxis dataKey="label" tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="applications" name="Applications" stroke="#6366F1" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="interviews" name="Interviews" stroke="#8B5CF6" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="offers" name="Offers" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Resume Effectiveness" subtitle="Compare conversion across every resume version" />
          <CardBody className="space-y-4 pt-3">
            {rStats.length === 0 ? (
              <p className="text-xs text-muted">No resumes tracked yet.</p>
            ) : (
              <>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rStats} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: 'rgb(var(--muted))', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="applications" name="Applications" fill="#6366F1" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="interviews" name="Interviews" fill="#8B5CF6" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="offers" name="Offers" fill="#10B981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted">
                        <th className="py-2 font-medium">Master Resume</th>
                        <th className="py-2 text-right font-medium">Versions</th>
                        <th className="py-2 text-right font-medium">Applications</th>
                        <th className="py-2 text-right font-medium">Interviews</th>
                        <th className="py-2 text-right font-medium">Interview %</th>
                        <th className="py-2 text-right font-medium">Offers</th>
                        <th className="py-2 text-right font-medium">Offer %</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rStats.map((r) => (
                        <tr key={r.id} className="border-b border-border/50 last:border-0">
                          <td className="py-2 font-medium">{r.name}</td>
                          <td className="py-2 text-right tabular-nums text-muted">{r.customVersions}</td>
                          <td className="py-2 text-right tabular-nums">{r.applications}</td>
                          <td className="py-2 text-right tabular-nums text-violet-400">{r.interviews}</td>
                          <td className="py-2 text-right tabular-nums text-primary">{r.interviewRate}%</td>
                          <td className="py-2 text-right tabular-nums text-success">{r.offers}</td>
                          <td className="py-2 text-right tabular-nums text-success">{r.offerPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Status Distribution" subtitle={`${jobs.length} total tracked jobs`} />
          <CardBody className="flex flex-col items-center justify-center pt-2">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={distData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={82} paddingAngle={3}>
                    {distData.map((d) => <Cell key={d.name} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 grid w-full grid-cols-2 gap-2 text-xs">
              {JOB_STATUSES.map((s) => (
                <div key={s} className="flex items-center justify-between rounded-lg bg-elevated/50 px-2.5 py-1.5">
                  <span className="inline-flex items-center gap-1.5 text-muted">
                    <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[s] }} />
                    {s}
                  </span>
                  <span className="font-semibold tabular-nums">{counts[s]}</span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>

      {wsSummary.workspaceCount > 0 && (
        <Card>
          <CardHeader
            title="Job-Specific Interview Readiness"
            subtitle={`${wsSummary.workspaceCount} active workspace${wsSummary.workspaceCount === 1 ? '' : 's'} · Avg readiness ${wsSummary.avgReadinessPct}% · ${wsSummary.practicedQuestions}/${wsSummary.totalQuestions} questions practiced · ${wsSummary.totalMocks} mock session${wsSummary.totalMocks === 1 ? '' : 's'}`}
            action={<Brain className="h-4 w-4 text-primary" />}
          />
          <CardBody className="grid gap-3 pt-3 md:grid-cols-2 lg:grid-cols-3">
            {wsSummary.byJob.map((w) => (
              <div key={w.jobId} className="space-y-2.5 rounded-xl border border-border bg-elevated/50 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{w.company}</p>
                    <p className="truncate text-xs text-muted">{w.role}</p>
                  </div>
                  <StatusBadge status={w.status} />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted">Readiness</span>
                    <span className="font-semibold tabular-nums">{w.readinessPct}%</span>
                  </div>
                  <Progress value={w.readinessPct} tone={w.readinessPct >= 75 ? 'success' : 'primary'} />
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>{w.practicedQuestions}/{w.totalQuestions} Qs · {w.mockCount} mocks · {w.notesCount} notes</span>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => goToWorkspace(w.jobId)}>
                    Open <ArrowUpRight className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            ))}
          </CardBody>
        </Card>
      )}
    </div>
  );
}
