import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CalendarDays, Clock, AlertTriangle } from 'lucide-react';
import type { OverviewPayload } from '../../types/workspace';
import { ClaymationScene } from '../clay/ClaymationScene';
import { AdminDashboardSkeleton } from '../ui/Skeleton';

interface AdminOverviewViewProps {
  data: OverviewPayload | null;
  loading: boolean;
  onNavigate: (section: string) => void;
}

const TASK_COLORS: Record<string, string> = {
  Assigned: '#2563EB',
  'In Progress': '#0284C7',
  'Submitted for Review': '#7C3AED',
  Completed: '#16A34A',
  Overdue: '#DC2626',
};

export function AdminOverviewView({ data, loading, onNavigate }: AdminOverviewViewProps) {
  if (loading || !data) {
    return <AdminDashboardSkeleton />;
  }

  const { kpis } = data;

  const kpiCards = [
    { label: 'Total Employees', value: kpis.totalEmployees, sub: `${kpis.activeEmployees} active`, tone: 'text-[#0B1B3B]' },
    { label: 'Present Today', value: kpis.presentToday, sub: `${kpis.lateToday} late arrival`, tone: 'text-emerald-700' },
    { label: 'Currently Working', value: kpis.currentlyWorking, sub: `${kpis.notPunchedYet} not punched yet`, tone: 'text-blue-700' },
    { label: 'Absent / On Leave', value: `${kpis.absentToday} / ${kpis.onLeaveToday}`, sub: 'IST shift tracked', tone: 'text-orange-700' },
    { label: 'Active Tasks', value: kpis.totalActiveTasks, sub: `${kpis.completedTasks} completed`, tone: 'text-[#0B1B3B]' },
    { label: 'Overdue Tasks', value: kpis.overdueTasks, sub: 'Needs attention', tone: kpis.overdueTasks > 0 ? 'text-red-700' : 'text-emerald-700' },
    { label: 'Pending Leaves', value: kpis.pendingLeaves, sub: `${kpis.pendingPermissions} permissions`, tone: 'text-violet-700' },
    { label: 'Daily Reports Today', value: kpis.todayReportsSubmitted, sub: `${kpis.pendingCorrections} att. corrections`, tone: 'text-blue-700' },
  ];

  return (
    <div className="space-y-6">
      {/* Live Workforce Overview Strip with Animated Claymation Operations Lead */}
      <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <ClaymationScene mode="admin-overview" size={96} surface="light" />
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base md:text-lg text-[#0B1B3B]">
              Live Workforce Pulse
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
              {kpis.presentToday} present today · {kpis.currentlyWorking} working now · {kpis.totalActiveTasks} active tasks · {kpis.pendingLeaves + kpis.pendingPermissions} pending approvals
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('employees')}
            className="h-9 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
          >
            Employee Directory
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="h-9 px-3.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            Assign Task
          </button>
        </div>
      </section>

      {/* KPI Grid — clean single-elevation flat cards with tabular figures */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className={`font-display text-2xl font-bold tabular-nums ${card.tone}`}>{card.value}</p>
            <p className="text-xs text-slate-500 tabular-nums">{card.sub}</p>
          </div>
        ))}
      </div>

      {/* Candidates Not Punched In Today (IST) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-semibold text-base text-[#0B1B3B]">
              Not Punched In Today ({data.notPunchedInCandidates?.length ?? 0})
            </h2>
            <p className="text-xs text-slate-500">
              Active candidates who have not recorded a punch-in yet for {data.today} (IST)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            <span>Open Attendance Management</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {(data.notPunchedInCandidates?.length ?? 0) === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            {kpis.activeEmployees === 0
              ? 'No active candidates added yet.'
              : 'All active candidates have punched in or have an approved leave today.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3">Candidate</th>
                  <th className="py-2.5 px-3">Department & Team</th>
                  <th className="py-2.5 px-3">Shift (IST)</th>
                  <th className="py-2.5 px-3">Contact</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.notPunchedInCandidates.map((cand) => (
                  <tr key={cand.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <p className="font-semibold text-slate-900">{cand.fullName}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {cand.employeeId} · {cand.designation}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      <p>{cand.department}</p>
                      <p className="text-[11px] text-slate-500">{cand.teamName}</p>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      {cand.shiftStartTime} – {cand.shiftEndTime}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                      {cand.mobileMasked}
                    </td>
                    <td className="py-2.5 px-3 font-semibold">
                      <span
                        className={
                          cand.attendanceState === 'Absent' ? 'text-red-700' : 'text-orange-700'
                        }
                      >
                        {cand.attendanceState === 'Absent' ? 'Not Punched In (Past Deadline)' : 'Not Punched In'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-[#0B1B3B]">
                7-Day Attendance Overview
              </h2>
              <p className="text-xs text-slate-500">Daily attendance distribution (IST)</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Attendance Log</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.attendanceTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="present" name="Present" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="late" name="Late" fill="#EA580C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="onLeave" name="On Leave" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="absent" name="Absent" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-semibold text-base text-[#0B1B3B]">
                Task Pipeline Status
              </h2>
              <p className="text-xs text-slate-500">Current distribution across all active assignments</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Manage Tasks</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.taskBreakdown} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]}>
                  {data.taskBreakdown.map((entry) => (
                    <Cell key={entry.status} fill={TASK_COLORS[entry.status] ?? '#1D4ED8'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Team Performance & Action Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Team Performance */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-[#0B1B3B]">Team Performance</h2>
            <button
              type="button"
              onClick={() => onNavigate('teams')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              View Teams
            </button>
          </div>
          <div className="space-y-4">
            {data.teamPerformance.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No teams or candidates added yet.
              </p>
            ) : (
              data.teamPerformance.map((team) => (
                <div key={team.teamId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-900 truncate">{team.name}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {team.avgProgress}% · {team.completedTasks}/{team.totalTasks} done
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-700 rounded-full transition-all"
                      style={{ width: `${team.avgProgress}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">{team.memberCount} active members</p>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Recent Leave Applications & Pending Actions */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-[#0B1B3B]">Recent Leave Requests</h2>
            <button
              type="button"
              onClick={() => onNavigate('leaves')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Review All
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No recent leave applications.</p>
            ) : (
              data.recentRequests.map((req) => (
                <div key={req.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{req.employeeName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {req.type} · {req.startDate} to {req.endDate}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      req.status === 'Approved'
                        ? 'text-emerald-700'
                        : req.status === 'Rejected'
                          ? 'text-red-700'
                          : 'text-orange-700'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Upcoming Holidays & Pending Admin Queue */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-[#0B1B3B]">
              Pending Actions & Holidays
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('holidays')}
              className="text-xs font-semibold text-blue-700 hover:underline"
            >
              Manage
            </button>
          </div>

          <div className="space-y-2 pb-3 border-b border-slate-100 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('leaves')}
              className="w-full flex items-center justify-between py-1.5 text-left hover:text-blue-700"
            >
              <span className="inline-flex items-center gap-2 text-slate-700">
                <Clock className="w-3.5 h-3.5 text-orange-600" />
                Pending leave approvals
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">{kpis.pendingLeaves}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="w-full flex items-center justify-between py-1.5 text-left hover:text-blue-700"
            >
              <span className="inline-flex items-center gap-2 text-slate-700">
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                Attendance correction requests
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">{kpis.pendingCorrections}</span>
            </button>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-500">Upcoming Organisation Holidays</p>
            {data.upcomingHolidays.length === 0 ? (
              <p className="text-xs text-slate-500">No upcoming holidays scheduled.</p>
            ) : (
              data.upcomingHolidays.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 text-slate-800 font-medium truncate">
                    <CalendarDays className="w-3.5 h-3.5 text-[#0B1B3B] shrink-0" />
                    <span className="truncate">{h.name}</span>
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums shrink-0">{h.holidayDate}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
