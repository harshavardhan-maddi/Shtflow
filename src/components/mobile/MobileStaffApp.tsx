import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  FileText,
  Home,
  KeyRound,
  LogOut,
  PartyPopper,
  Plus,
  Send,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { apiRequest, subscribeRealtime } from '../../lib/api';
import {
  formatDurationMinutes,
  formatIstClock,
  getIstDateString,
  listUpcomingWeeklyOffDates,
} from '../../utils/workforce';
import type {
  AttendanceRecord,
  CalendarDayItem,
  DailyReportItem,
  HolidayItem,
  LeaveRequestItem,
  NotificationItem,
  PermissionRequestItem,
  SessionContextPayload,
  TaskItem,
  TodayAttendancePayload,
} from '../../types/workspace';
import { ShtBrandMark } from '../brand/ShtBrandMark';
import { ShtWebsiteFooter } from '../brand/ShtWebsiteFooter';
import { ClaymationScene, type ClaySceneMode } from '../clay/ClaymationScene';
import { ClayModuleTransition } from '../clay/ClayModuleTransition';
import { BottomSheet } from '../ui/BottomSheet';
import { MobileHomeSkeleton } from '../ui/Skeleton';
import { CalendarView } from '../shared/CalendarView';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';

interface MobileStaffAppProps {
  session: SessionContextPayload;
  onSwitchToAdmin?: () => void;
  onLogout: () => void;
}

type MobileTab = 'home' | 'tasks' | 'attendance' | 'calendar' | 'profile';

const LEAVE_TYPES = [
  'Casual Leave',
  'Sick Leave',
  'Personal Leave',
  'Emergency Leave',
  'Official Leave',
  'Half-Day Leave',
  'Unpaid Leave',
];

const PERMISSION_TYPES = [
  'Late Arrival Permission',
  'Early Departure Permission',
  'Short Break Permission',
  'Personal Work Permission',
  'Other Permission',
];

export function MobileStaffApp({ session, onSwitchToAdmin, onLogout }: MobileStaffAppProps) {
  const [tab, setTab] = useState<MobileTab>('home');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState<{ text: string; clay?: ClaySceneMode } | null>(null);

  const [todayAtt, setTodayAtt] = useState<TodayAttendancePayload | null>(null);
  const [attHistory, setAttHistory] = useState<AttendanceRecord[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReportItem[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionRequestItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Calendar state
  const [calMonth, setCalMonth] = useState(getIstDateString().slice(0, 7));
  const [calDays, setCalDays] = useState<CalendarDayItem[]>([]);
  const [calLoading, setCalLoading] = useState(false);

  // Live work duration timer (ticks every second while punched in)
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Native Material 3 Bottom Sheets (ZERO traditional modals/dialogs!)
  const [sheet, setSheet] = useState<
    | null
    | 'punch-in'
    | 'punch-out'
    | 'correction'
    | 'task-detail'
    | 'daily-report'
    | 'apply-leave'
    | 'apply-permission'
    | 'calendar-day'
    | 'notifications'
    | 'holidays'
    | 'privacy-consent'
    | 'change-password'
  >(null);

  const [activeTask, setActiveTask] = useState<TaskItem | null>(null);
  const [selectedDay, setSelectedDay] = useState<CalendarDayItem | null>(null);
  const [taskFilter, setTaskFilter] = useState('All');

  // Form states inside Bottom Sheets
  const [breakInput, setBreakInput] = useState(60);
  const [submitting, setSubmitting] = useState(false);

  const [taskProgress, setTaskProgress] = useState(50);
  const [taskNextStatus, setTaskNextStatus] = useState('In Progress');
  const [taskWorkDone, setTaskWorkDone] = useState('');
  const [taskWorkLeft, setTaskWorkLeft] = useState('');
  const [taskBlocker, setTaskBlocker] = useState('');

  const [reportTaskId, setReportTaskId] = useState('');
  const [reportWork, setReportWork] = useState('');
  const [reportProgress, setReportProgress] = useState(60);
  const [reportRemaining, setReportRemaining] = useState('');
  const [reportChallenges, setReportChallenges] = useState('');
  const [reportNextPlan, setReportNextPlan] = useState('');

  const [leaveForm, setLeaveForm] = useState({
    leaveType: 'Casual Leave',
    startDate: getIstDateString(),
    endDate: getIstDateString(),
    durationType: 'Full Day',
    reason: '',
    contactDuringLeave: '',
  });

  const [permForm, setPermForm] = useState({
    permissionType: 'Late Arrival Permission',
    requestDate: getIstDateString(),
    startTime: '09:30',
    endTime: '10:30',
    reason: '',
  });

  const [corrForm, setCorrForm] = useState({
    workDate: getIstDateString(),
    requestedPunchIn: '09:30',
    requestedPunchOut: '18:30',
    reason: '',
  });

  const [analyticsConsent, setAnalyticsConsent] = useState(
    Boolean(session.consents?.analytics_cookies?.accepted),
  );

  const loadWorkspace = useCallback(async () => {
    setError('');
    try {
      const [tAtt, attRes, taskRes, repRes, leaveRes, permRes, holRes, notifRes] = await Promise.all([
        apiRequest<TodayAttendancePayload>('/api/attendance/today'),
        apiRequest<{ records: AttendanceRecord[] }>('/api/attendance'),
        apiRequest<{ tasks: TaskItem[] }>('/api/tasks'),
        apiRequest<{ reports: DailyReportItem[] }>('/api/daily-reports'),
        apiRequest<{ leaves: LeaveRequestItem[] }>('/api/leaves'),
        apiRequest<{ permissions: PermissionRequestItem[] }>('/api/permissions'),
        apiRequest<{ holidays: HolidayItem[] }>('/api/holidays'),
        apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
      ]);
      setTodayAtt(tAtt);
      setAttHistory(attRes.records);
      setTasks(taskRes.tasks);
      setDailyReports(repRes.reports);
      setLeaves(leaveRes.leaves);
      setPermissions(permRes.permissions);
      setHolidays(holRes.holidays);
      setNotifications(notifRes.notifications);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sync mobile workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadCalendar = useCallback(async () => {
    setCalLoading(true);
    try {
      const res = await apiRequest<{ days: CalendarDayItem[] }>(
        `/api/calendar?month=${encodeURIComponent(calMonth)}&scope=personal`,
      );
      setCalDays(res.days);
    } finally {
      setCalLoading(false);
    }
  }, [calMonth]);

  useEffect(() => {
    loadWorkspace();
    const unsub = subscribeRealtime(() => {
      loadWorkspace();
    });
    return unsub;
  }, [loadWorkspace]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  // Live running work timer while punched in
  useEffect(() => {
    if (todayAtt?.state !== 'PUNCHED_IN' || !todayAtt.activeSession?.punchInAt) {
      setElapsedSeconds(0);
      return;
    }
    const startMs = new Date(todayAtt.activeSession.punchInAt).getTime();
    const tick = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [todayAtt]);

  // Auto-dismiss transient toast banner cleanly after 5s
  useEffect(() => {
    if (!banner) return;
    const timer = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [banner]);

  // Clear transient banner when changing tabs
  useEffect(() => {
    setBanner(null);
  }, [tab]);

  const formatTimer = (secs: number) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleConfirmPunchIn = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{
        attendance: AttendanceRecord;
        activeSession: TodayAttendancePayload['activeSession'];
        state: 'PUNCHED_IN';
      }>('/api/attendance/punch-in', {
        method: 'POST',
        body: JSON.stringify({ source: 'Mobile' }),
      });
      setTodayAtt((prev) =>
        prev
          ? {
              ...prev,
              attendance: res.attendance,
              activeSession: res.activeSession,
              state: 'PUNCHED_IN',
            }
          : prev,
      );
      setSheet(null);
      setBanner({ text: 'Punch-in recorded on server (IST). Have a productive workday!', clay: 'celebrate' });
      void loadWorkspace();
      void loadCalendar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Punch-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPunchOut = async () => {
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{
        attendance: AttendanceRecord;
        state: 'COMPLETED';
      }>('/api/attendance/punch-out', {
        method: 'POST',
        body: JSON.stringify({ breakMinutes: breakInput }),
      });
      setTodayAtt((prev) =>
        prev
          ? {
              ...prev,
              attendance: res.attendance,
              activeSession: null,
              state: 'COMPLETED',
            }
          : prev,
      );
      setSheet(null);
      setBanner({ text: "Today's attendance completed and locked cleanly.", clay: 'punch-out' });
      void loadWorkspace();
      void loadCalendar();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Punch-out failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTask) return;
    setSubmitting(true);
    setError('');
    try {
      await apiRequest(`/api/tasks/${activeTask.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: taskNextStatus,
          progressPercent: taskProgress,
          workCompleted: taskWorkDone,
          workRemaining: taskWorkLeft,
          challengesFaced: taskBlocker,
          updateType: taskBlocker ? 'blocker' : 'progress',
        }),
      });
      setSheet(null);
      setBanner({
        text: `${activeTask.taskCode} updated (${taskProgress}% · ${taskNextStatus}).`,
        clay: taskNextStatus === 'Submitted for Review' ? 'celebrate' : 'task-work',
      });
      await loadWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update task.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDailyReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/daily-reports', {
        method: 'POST',
        body: JSON.stringify({
          taskId: reportTaskId ? Number(reportTaskId) : null,
          workCompleted: reportWork,
          progressPercent: reportProgress,
          workRemaining: reportRemaining,
          challenges: reportChallenges,
          nextDayPlan: reportNextPlan,
        }),
      });
      setSheet(null);
      setReportWork('');
      setReportRemaining('');
      setReportChallenges('');
      setReportNextPlan('');
      setBanner({ text: 'Daily work report submitted to your Team Leader.', clay: 'celebrate' });
      await loadWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to submit daily report.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/leaves', {
        method: 'POST',
        body: JSON.stringify(leaveForm),
      });
      setSheet(null);
      setLeaveForm({ ...leaveForm, reason: '' });
      setBanner({ text: 'Leave request sent for Team Leader & HR approval.', clay: 'leave-calendar' });
      await loadWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to apply for leave.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyPermission = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/permissions', {
        method: 'POST',
        body: JSON.stringify(permForm),
      });
      setSheet(null);
      setPermForm({ ...permForm, reason: '' });
      setBanner({ text: 'Permission request submitted.', clay: 'celebrate' });
      await loadWorkspace();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to submit permission.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await apiRequest('/api/attendance/corrections', {
        method: 'POST',
        body: JSON.stringify(corrForm),
      });
      setSheet(null);
      setCorrForm({ ...corrForm, reason: '' });
      setBanner({ text: 'Attendance correction request sent to HR/Admin.', clay: 'celebrate' });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to submit correction.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSavePrivacyConsent = async () => {
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/consent', {
        method: 'POST',
        body: JSON.stringify({
          acceptTerms: true,
          acceptPrivacy: true,
          analyticsCookies: analyticsConsent,
          marketingCookies: false,
        }),
      });
      setSheet(null);
      setBanner({ text: 'Privacy & consent preferences updated.' });
    } finally {
      setSubmitting(false);
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const todayFormatted = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });

  const taskStats = {
    total: tasks.length,
    pending: tasks.filter((t) => ['Assigned', 'Accepted', 'On Hold'].includes(t.status)).length,
    inProgress: tasks.filter((t) => ['In Progress', 'Submitted for Review', 'Revision Required'].includes(t.status)).length,
    completed: tasks.filter((t) => t.status === 'Completed').length,
    overdue: tasks.filter((t) => t.status === 'Overdue').length,
  };

  const filteredTasks =
    taskFilter === 'All'
      ? tasks
      : tasks.filter((t) => t.status === taskFilter);

  const todayIst = getIstDateString();
  const festivalToday = holidays.find(
    (h) => h.holidayDate === todayIst && h.category === 'Festival Holidays',
  );

  // Upcoming days off: admin-declared holidays plus every Sunday (fixed weekly off) for the next ~3 months
  const upcomingDeclared = holidays.filter((h) => h.holidayDate >= todayIst);
  const declaredDates = new Set(upcomingDeclared.map((h) => h.holidayDate));
  const upcomingDaysOff = [
    ...upcomingDeclared.map((h) => ({
      key: `h-${h.id}`,
      name: h.name,
      date: h.holidayDate,
      detail: h.category === 'Festival Holidays' ? 'Festival holiday' : `${h.category} · ${h.scope}`,
      isWeeklyOff: false,
    })),
    ...listUpcomingWeeklyOffDates(todayIst, 90)
      .filter((d) => !declaredDates.has(d))
      .map((d) => ({ key: `wo-${d}`, name: 'Sunday', date: d, detail: 'Weekly Off', isWeeklyOff: true })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const targetWorkMins = (todayAtt?.dailyWorkingHours ?? 8) * 60;
  const currentWorkedMins =
    todayAtt?.state === 'PUNCHED_IN'
      ? Math.floor(elapsedSeconds / 60)
      : todayAtt?.attendance?.totalWorkedMinutes ?? 0;
  const remainingWorkMins = Math.max(0, targetWorkMins - currentWorkedMins);

  const openTaskSheet = (task: TaskItem) => {
    setActiveTask(task);
    setTaskProgress(task.progressPercent);
    setTaskNextStatus(task.status === 'Assigned' ? 'Accepted' : task.status);
    setTaskWorkDone('');
    setTaskWorkLeft('');
    setTaskBlocker('');
    setSheet('task-detail');
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 flex flex-col pb-20">
      {/* Compact Sticky Top App Bar (56px — keeps total sticky height well under 15% cap) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-3">
        <ShtBrandMark size="sm" showWordmark />
        <div className="flex items-center gap-2 shrink-0">
          {onSwitchToAdmin && (
            <button
              type="button"
              onClick={onSwitchToAdmin}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#0B1B3B] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5 text-blue-700" />
              <span>Admin Web</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSheet('notifications')}
            aria-label={`Notifications (${unreadCount} unread)`}
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-700 relative"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 text-[10px] font-mono font-bold text-white bg-blue-700 rounded-full min-w-[16px] h-4 px-1 flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Responsive Content Container (Mobile-first 390px, expands cleanly to max-w-6xl on desktop!) */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 lg:px-8 py-5 space-y-5">
        {error && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between">
            <span>{error}</span>
            <button type="button" onClick={loadWorkspace} className="font-semibold underline">
              Retry
            </button>
          </div>
        )}

        {festivalToday && (
          <div
            role="status"
            className="bg-gradient-to-r from-pink-50 via-amber-50 to-orange-50 border border-pink-200 rounded-2xl p-4 flex items-center gap-3"
          >
            <ClaymationScene mode="celebrate" size={64} />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-pink-900 inline-flex items-center gap-1.5">
                <PartyPopper className="w-4 h-4 shrink-0" />
                Happy {festivalToday.name}, {session.employee.fullName.split(' ')[0]}!
              </p>
              <p className="text-xs text-pink-800/80 mt-0.5">
                Wishing you and your family joy and prosperity. Enjoy the holiday!
              </p>
            </div>
          </div>
        )}

        {banner && (
          <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {banner.clay && <ClaymationScene mode={banner.clay} size={56} />}
              <p className="text-xs font-semibold text-[#0B1B3B]">{banner.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-medium text-blue-700 hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <MobileHomeSkeleton />
        ) : (
          <div className="relative">
            {/* Pure-emotion text-free claymation shift animation between mobile modules */}
            <ClayModuleTransition transitionKey={tab} scope="viewport" />

            {/* ==================== TAB 1: HOME ==================== */}
            {tab === 'home' && (
              <div key="tab-home" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start animate-clay-module-reveal">
                {/* Left Column: Welcome + Attendance Card */}
                <div className="lg:col-span-7 space-y-5">
                  {/* Welcome Card */}
                  <section className="bg-[#0B1B3B] text-white rounded-3xl p-5 flex items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs text-blue-200">{todayFormatted}</p>
                      <h1 className="font-display text-xl font-bold truncate">
                        {session.employee.fullName}
                      </h1>
                      <p className="text-xs text-blue-100/85 font-mono">
                        {session.employee.employeeId} · {session.employee.designation}
                      </p>
                      <p className="text-xs text-blue-200/80 pt-1">
                        Team: {session.team?.name ?? 'General'}
                        {session.teamLeader ? ` · Lead: ${session.teamLeader.fullName}` : ''}
                      </p>
                    </div>
                    <div className="w-14 h-14 rounded-2xl bg-blue-700 text-white font-display font-bold text-lg flex items-center justify-center shrink-0">
                      {session.employee.fullName
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')}
                    </div>
                  </section>

                  {/* Prominent Attendance Card */}
                  <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <ClaymationScene
                          mode={
                            todayAtt?.state === 'COMPLETED'
                              ? 'celebrate'
                              : todayAtt?.state === 'PUNCHED_IN'
                                ? 'daily-reports'
                                : 'punch-in'
                          }
                          size={72}
                          surface="light"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-500">Today&apos;s Attendance (IST)</p>
                          <h2 className="font-display text-lg font-bold text-[#0B1B3B] mt-0.5">
                            {todayAtt?.state === 'PUNCHED_IN'
                              ? 'Active Work Session'
                              : todayAtt?.state === 'COMPLETED'
                                ? 'Attendance Completed'
                                : 'Ready to Start Shift'}
                          </h2>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          todayAtt?.state === 'PUNCHED_IN'
                            ? 'text-blue-700'
                            : todayAtt?.state === 'COMPLETED'
                              ? 'text-emerald-700'
                              : 'text-orange-700'
                        }`}
                      >
                        {todayAtt?.attendance?.status ?? 'Not Punched In'}
                      </span>
                    </div>

                    {todayAtt?.state === 'PUNCHED_IN' && (
                      <div className="bg-blue-50/80 border border-blue-100 rounded-2xl p-4 flex items-center justify-between">
                        <div>
                          <p className="text-xs text-blue-800 font-medium">Running Work Duration</p>
                          <p className="font-mono text-2xl font-bold text-[#0B1B3B] tabular-nums mt-0.5">
                            {formatTimer(elapsedSeconds)}
                          </p>
                        </div>
                        <ClaymationScene mode="task-work" size={64} />
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
                      <div className="bg-slate-50 rounded-xl p-3">
                        <p className="text-slate-500">Punch In</p>
                        <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                          {formatIstClock(todayAtt?.attendance?.firstPunchInAt)}
                        </p>
                      </div>
                      <div className="bg-slate-50 rounded-xl p-3">
                        <p className="text-slate-500">Punch Out</p>
                        <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                          {formatIstClock(todayAtt?.attendance?.lastPunchOutAt)}
                        </p>
                      </div>
                      <div className="bg-slate-50 rounded-xl p-3">
                        <p className="text-slate-500">Worked / Break</p>
                        <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                          {formatDurationMinutes(currentWorkedMins)} / {todayAtt?.attendance?.breakMinutes ?? 0}m
                        </p>
                      </div>
                      <div className="bg-slate-50 rounded-xl p-3">
                        <p className="text-slate-500">Remaining</p>
                        <p className="font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                          {formatDurationMinutes(remainingWorkMins)}
                        </p>
                      </div>
                    </div>

                    {/* Prominent Attendance Action Button — exact requested labels */}
                    {todayAtt?.state === 'NOT_PUNCHED_IN' && (
                      <button
                        type="button"
                        onClick={() => setSheet('punch-in')}
                        className="w-full min-h-[50px] rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-display font-bold text-sm tracking-wide transition-colors"
                      >
                        PUNCH IN
                      </button>
                    )}
                    {todayAtt?.state === 'PUNCHED_IN' && (
                      <button
                        type="button"
                        onClick={() => setSheet('punch-out')}
                        className="w-full min-h-[50px] rounded-2xl bg-[#0B1B3B] hover:bg-[#132B5C] text-white font-display font-bold text-sm tracking-wide transition-colors"
                      >
                        PUNCHED IN — PUNCH OUT
                      </button>
                    )}
                    {todayAtt?.state === 'COMPLETED' && (
                      <div className="w-full min-h-[50px] rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-display font-bold text-sm flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>TODAY&apos;S ATTENDANCE COMPLETED</span>
                      </div>
                    )}
                  </section>

                  {/* Quick Actions Grid */}
                  <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
                    <h2 className="font-display font-semibold text-sm text-[#0B1B3B]">Quick Actions</h2>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { label: 'My Tasks', icon: CheckSquare, action: () => setTab('tasks') },
                        { label: 'Daily Updates', icon: FileText, action: () => setSheet('daily-report') },
                        { label: 'Attendance', icon: Clock, action: () => setTab('attendance') },
                        { label: 'Apply Leave', icon: CalendarDays, action: () => setSheet('apply-leave') },
                        { label: 'Permission', icon: Send, action: () => setSheet('apply-permission') },
                        { label: 'Team Calendar', icon: Calendar, action: () => setTab('calendar') },
                        { label: 'Holidays', icon: CalendarDays, action: () => setSheet('holidays') },
                        { label: 'My Profile', icon: User, action: () => setTab('profile') },
                      ].map((qa) => {
                        const Icon = qa.icon;
                        return (
                          <button
                            key={qa.label}
                            type="button"
                            onClick={qa.action}
                            className="min-h-[64px] p-3 rounded-2xl border border-slate-200 hover:bg-blue-50/70 hover:border-blue-200 transition-colors flex flex-col items-center justify-center gap-1.5 text-center"
                          >
                            <Icon className="w-4 h-4 text-blue-700" />
                            <span className="text-xs font-semibold text-slate-800 whitespace-nowrap">{qa.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Right Column: Task Summary + Upcoming Holidays */}
                <div className="lg:col-span-5 space-y-5">
                  <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-semibold text-base text-[#0B1B3B]">Task Summary</h2>
                      <button
                        type="button"
                        onClick={() => setTab('tasks')}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        View All
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                      <div className="p-3 rounded-2xl bg-slate-50">
                        <p className="text-[11px] text-slate-500">Assigned</p>
                        <p className="font-display text-xl font-bold text-[#0B1B3B] tabular-nums">{taskStats.total}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-slate-50">
                        <p className="text-[11px] text-slate-500">Pending</p>
                        <p className="font-display text-xl font-bold text-orange-700 tabular-nums">{taskStats.pending}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-slate-50">
                        <p className="text-[11px] text-slate-500">In Progress</p>
                        <p className="font-display text-xl font-bold text-blue-700 tabular-nums">{taskStats.inProgress}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-slate-50">
                        <p className="text-[11px] text-slate-500">Completed</p>
                        <p className="font-display text-xl font-bold text-emerald-700 tabular-nums">{taskStats.completed}</p>
                      </div>
                      <div className="p-3 rounded-2xl bg-slate-50">
                        <p className="text-[11px] text-slate-500">Overdue</p>
                        <p className="font-display text-xl font-bold text-red-700 tabular-nums">{taskStats.overdue}</p>
                      </div>
                    </div>
                  </section>

                  <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-display font-semibold text-base text-[#0B1B3B]">Upcoming Holidays</h2>
                      <button
                        type="button"
                        onClick={() => setSheet('holidays')}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        See All
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {upcomingDaysOff.slice(0, 4).map((h) => (
                        <div key={h.key} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                          <span className="min-w-0 truncate">
                            <span className="font-semibold text-slate-900">{h.name}</span>
                            {h.isWeeklyOff && <span className="text-slate-500"> · Weekly Off</span>}
                          </span>
                          <span className="font-mono text-slate-500 tabular-nums shrink-0">{h.date}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: MY TASKS ==================== */}
            {tab === 'tasks' && (
              <div key="tab-tasks" className="space-y-4 animate-clay-module-reveal">
                <div className="flex items-center gap-3.5 pb-2 border-b border-slate-200/70">
                  <ClaymationScene mode="task-work" size={72} surface="light" />
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-base text-[#0B1B3B]">My Assigned Tasks</h2>
                    <p className="text-xs text-slate-500">
                      Update task progress and submit daily work reports directly to your Team Leader
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto max-w-full">
                    {[
                      { value: 'All', label: 'All' },
                      { value: 'Assigned', label: 'Assigned' },
                      { value: 'In Progress', label: 'In Progress' },
                      { value: 'Submitted for Review', label: 'In Review' },
                      { value: 'Completed', label: 'Completed' },
                    ].map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        onClick={() => setTaskFilter(st.value)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                          taskFilter === st.value ? 'bg-white text-[#0B1B3B] shadow-sm' : 'text-slate-600'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheet('daily-report')}
                    className="min-h-[42px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Submit Daily Report</span>
                  </button>
                </div>

                {filteredTasks.length === 0 ? (
                  <div className="py-8 flex flex-col items-center text-center space-y-2">
                    <ClaymationScene
                      mode={taskFilter === 'Completed' ? 'empty-done' : 'empty-tasks'}
                      size={160}
                      caption="No tasks in this category right now."
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => openTaskSheet(task)}
                        className="bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-5 text-left space-y-3 transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-mono text-slate-500">
                              {task.taskCode} · Due {task.dueDate}
                            </p>
                            <h3 className="font-display font-semibold text-base text-[#0B1B3B] mt-0.5">
                              {task.title}
                            </h3>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${
                              task.priority === 'Critical'
                                ? 'text-red-700'
                                : task.priority === 'High'
                                  ? 'text-orange-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {task.priority}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 line-clamp-2">{task.description}</p>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-blue-700">{task.status}</span>
                            <span className="font-mono tabular-nums text-slate-600">{task.progressPercent}%</span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-blue-700 rounded-full transition-all"
                              style={{ width: `${task.progressPercent}%` }}
                            />
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Recent Daily Work Reports */}
                <section className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3">
                  <h2 className="font-display font-semibold text-sm text-[#0B1B3B]">
                    Recent Daily Work Updates ({dailyReports.length})
                  </h2>
                  <div className="divide-y divide-slate-100">
                    {dailyReports.slice(0, 5).map((r) => (
                      <div key={r.id} className="py-3 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">
                            {r.reportDate} · {r.taskCode || 'General'} ({r.progressPercent}%)
                          </span>
                          <span className="font-semibold text-blue-700">{r.reviewStatus}</span>
                        </div>
                        <p className="text-slate-600">{r.workCompleted}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* ==================== TAB 3: ATTENDANCE ==================== */}
            {tab === 'attendance' && (
              <div key="tab-attendance" className="space-y-5 animate-clay-module-reveal">
                <section className="bg-white border border-slate-200 rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ClaymationScene mode="attendance" size={76} surface="light" />
                    <div className="space-y-1 min-w-0">
                      <h2 className="font-display text-lg font-bold text-[#0B1B3B]">
                        Shift Attendance Ledger
                      </h2>
                      <p className="text-xs text-slate-500 font-mono">
                        Target work time: {session.employee.dailyWorkingHours}h/day · Break:{' '}
                        {session.employee.breakDurationMinutes}m
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {todayAtt?.state === 'NOT_PUNCHED_IN' && (
                      <button
                        type="button"
                        onClick={() => setSheet('punch-in')}
                        className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white text-xs font-bold"
                      >
                        PUNCH IN
                      </button>
                    )}
                    {todayAtt?.state === 'PUNCHED_IN' && (
                      <button
                        type="button"
                        onClick={() => setSheet('punch-out')}
                        className="min-h-[44px] px-4 rounded-xl bg-[#0B1B3B] text-white text-xs font-bold"
                      >
                        PUNCH OUT
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSheet('correction')}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
                    >
                      Request Correction
                    </button>
                  </div>
                </section>

                <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100">
                    <h3 className="font-display font-semibold text-sm text-[#0B1B3B]">
                      Personal Punch History (Server-Verified)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Direct edits are disabled by policy. Use Request Correction for missed punches.
                    </p>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {attHistory.map((rec) => (
                      <div key={rec.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-slate-900 tabular-nums">{rec.workDate}</p>
                          <p className="text-slate-500 font-mono tabular-nums mt-0.5">
                            In: {formatIstClock(rec.firstPunchInAt)} · Out: {formatIstClock(rec.lastPunchOutAt)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-slate-900">{rec.status}</p>
                          <p className="font-mono text-slate-500 tabular-nums">
                            {formatDurationMinutes(rec.totalWorkedMinutes)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {/* ==================== TAB 4: CALENDAR ==================== */}
            {tab === 'calendar' && (
              <div key="tab-calendar" className="space-y-4 animate-clay-module-reveal">
                <div className="flex items-center gap-3.5 pb-2 border-b border-slate-200/70">
                  <ClaymationScene mode="calendar" size={72} surface="light" />
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-base text-[#0B1B3B]">
                      Personal & Team Calendar
                    </h2>
                    <p className="text-xs text-slate-500">
                      Attendance history, approved leaves, and upcoming organisation holidays
                    </p>
                  </div>
                </div>
                <CalendarView
                  month={calMonth}
                  days={calDays}
                  loading={calLoading}
                  onMonthChange={setCalMonth}
                  onSelectDay={(d) => {
                    setSelectedDay(d);
                    setSheet('calendar-day');
                  }}
                  selectedDate={selectedDay?.date}
                />
              </div>
            )}

            {/* ==================== TAB 5: PROFILE & LEAVES ==================== */}
            {tab === 'profile' && (
              <div key="tab-profile" className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-clay-module-reveal">
                <section className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <ClaymationScene mode="profile" size={76} surface="light" />
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-lg text-[#0B1B3B]">
                        {session.employee.fullName}
                      </h2>
                      <p className="text-xs font-mono text-slate-500">
                        {session.employee.employeeId} (Permanent) · {session.employee.designation}
                      </p>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Department</span>
                      <span className="font-semibold text-slate-900">{session.employee.department}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Team</span>
                      <span className="font-semibold text-slate-900">{session.team?.name ?? 'General'}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Registered Mobile</span>
                      <span className="font-mono font-semibold text-slate-900">{session.employee.mobileMasked}</span>
                    </div>
                    <div className="py-2.5 flex justify-between">
                      <span className="text-slate-500">Target Work Time</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {session.employee.dailyWorkingHours}h per day
                      </span>
                    </div>
                  </div>
                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setSheet('change-password')}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-4 h-4 text-blue-700" />
                      <span>Change Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheet('privacy-consent')}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4 text-blue-700" />
                      <span>Terms, Privacy & Consent Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-red-200 hover:bg-red-50 text-xs font-semibold text-red-700 inline-flex items-center justify-center gap-2"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out of SHT Flow</span>
                    </button>
                  </div>
                </section>

                <section className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display font-semibold text-base text-[#0B1B3B]">
                      Leave & Permission Dashboard
                    </h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSheet('apply-leave')}
                        className="min-h-[40px] px-3.5 rounded-xl bg-blue-700 text-white text-xs font-semibold"
                      >
                        Apply Leave
                      </button>
                      <button
                        type="button"
                        onClick={() => setSheet('apply-permission')}
                        className="min-h-[40px] px-3.5 rounded-xl border border-violet-300 text-violet-800 text-xs font-semibold"
                      >
                        Request Permission
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-center text-xs">
                    <div className="p-3 rounded-2xl bg-emerald-50">
                      <p className="text-emerald-700">Approved</p>
                      <p className="font-display text-xl font-bold text-emerald-900 tabular-nums">
                        {leaves.filter((l) => l.status === 'Approved').length}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-orange-50">
                      <p className="text-orange-700">Pending</p>
                      <p className="font-display text-xl font-bold text-orange-900 tabular-nums">
                        {leaves.filter((l) => ['Pending', 'Under Review'].includes(l.status)).length}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-red-50">
                      <p className="text-red-700">Rejected</p>
                      <p className="font-display text-xl font-bold text-red-900 tabular-nums">
                        {leaves.filter((l) => l.status === 'Rejected').length}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {leaves.map((l) => (
                      <div key={l.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {l.leaveType} ({l.durationType})
                          </p>
                          <p className="font-mono text-slate-500 tabular-nums">
                            {l.startDate} to {l.endDate}
                          </p>
                        </div>
                        <span className="font-semibold text-blue-700">{l.status}</span>
                      </div>
                    ))}
                    {permissions.map((p) => (
                      <div key={`p-${p.id}`} className="py-3 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-semibold text-violet-900">{p.permissionType}</p>
                          <p className="font-mono text-slate-500 tabular-nums">
                            {p.requestDate} · {p.startTime}–{p.endTime}
                          </p>
                        </div>
                        <span className="font-semibold text-violet-700">{p.status}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        )}
        <div className="pt-4">
          <ShtWebsiteFooter variant="light" compact />
        </div>
      </main>

      {/* ==================== 5-TAB MATERIAL 3 BOTTOM NAVIGATION ==================== */}
      <nav
        aria-label="Mobile Staff Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200"
      >
        <div className="max-w-2xl mx-auto h-full grid grid-cols-5 items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'tasks', label: 'My Tasks', icon: CheckSquare },
              { id: 'attendance', label: 'Attendance', icon: Clock },
              { id: 'calendar', label: 'Calendar', icon: Calendar },
              { id: 'profile', label: 'Profile', icon: User },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-blue-700 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ==================== MATERIAL 3 BOTTOM SHEETS (ZERO POPUP MODALS) ==================== */}

      {/* 1. Punch-In Confirmation Bottom Sheet */}
      <BottomSheet
        open={sheet === 'punch-in'}
        onClose={() => setSheet(null)}
        title="Confirm Shift Punch In"
        subtitle={`Server-authoritative IST timestamp · Target ${session.employee.dailyWorkingHours}h for a full day`}
        footer={
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirmPunchIn}
            className="w-full min-h-[48px] rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-display font-bold text-sm"
          >
            {submitting ? 'Recording Punch In...' : 'Confirm & Punch In Now'}
          </button>
        }
      >
        <div className="flex flex-col items-center text-center space-y-3 py-2">
          <ClaymationScene mode="punch-in" size={140} />
          <p className="text-sm text-slate-700 max-w-sm">
            Your punch-in time will be verified by the Sakith Harvan Technologies server in Asia/Kolkata timezone.
          </p>
        </div>
      </BottomSheet>

      {/* 2. Punch-Out Confirmation Bottom Sheet */}
      <BottomSheet
        open={sheet === 'punch-out'}
        onClose={() => setSheet(null)}
        title="Confirm Shift Punch Out"
        subtitle="Closes your active attendance session for today"
        footer={
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirmPunchOut}
            className="w-full min-h-[48px] rounded-2xl bg-[#0B1B3B] hover:bg-[#132B5C] text-white font-display font-bold text-sm"
          >
            {submitting ? 'Closing Session...' : 'Confirm & Punch Out'}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="flex justify-center">
            <ClaymationScene mode="punch-out" size={120} />
          </div>
          <div>
            <label htmlFor="break-mins" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Break Taken Today (Minutes)
            </label>
            <input
              id="break-mins"
              type="number"
              min={0}
              max={180}
              value={breakInput}
              onChange={(e) => setBreakInput(Number(e.target.value))}
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 font-mono text-sm"
            />
          </div>
        </div>
      </BottomSheet>

      {/* 3. Task Details & Progress Update Bottom Sheet */}
      <BottomSheet
        open={sheet === 'task-detail' && activeTask !== null}
        onClose={() => setSheet(null)}
        title={activeTask ? `${activeTask.taskCode} — ${activeTask.title}` : 'Task Details'}
        subtitle={activeTask ? `Due ${activeTask.dueDate} · Priority: ${activeTask.priority}` : ''}
        fullHeight
      >
        {activeTask && (
          <form onSubmit={handleUpdateTask} className="space-y-4">
            <p className="text-xs text-slate-700 leading-relaxed">{activeTask.description}</p>
            {activeTask.expectedDeliverables && (
              <div className="p-3 rounded-xl bg-blue-50/70 text-xs text-slate-800">
                <strong className="font-semibold">Deliverables:</strong> {activeTask.expectedDeliverables}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Task Status</label>
                <select
                  value={taskNextStatus}
                  onChange={(e) => setTaskNextStatus(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="Accepted">Accepted</option>
                  <option value="In Progress">In Progress</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Submitted for Review">Submit for Review</option>
                  {!activeTask.requiresReview && <option value="Completed">Completed</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Progress: <span className="font-mono">{taskProgress}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={taskProgress}
                  onChange={(e) => setTaskProgress(Number(e.target.value))}
                  className="w-full mt-3 accent-blue-700"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Completed</label>
              <textarea
                rows={2}
                value={taskWorkDone}
                onChange={(e) => setTaskWorkDone(e.target.value)}
                placeholder="Summarize progress completed..."
                className="w-full p-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Remaining</label>
              <input
                type="text"
                value={taskWorkLeft}
                onChange={(e) => setTaskWorkLeft(e.target.value)}
                placeholder="Next steps remaining..."
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Blockers / Clarification Needed (Optional)
              </label>
              <input
                type="text"
                value={taskBlocker}
                onChange={(e) => setTaskBlocker(e.target.value)}
                placeholder="Report any blockers to Team Leader..."
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            {activeTask.requiresReview && session.employee.roleSlug === 'staff' && (
              <p className="text-[11px] text-slate-500">
                This task requires authorised Team Leader / Admin review before final completion.
              </p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[48px] rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm"
            >
              {submitting ? 'Saving Update...' : 'Save Task Progress'}
            </button>
          </form>
        )}
      </BottomSheet>

      {/* 4. Daily Work Report Bottom Sheet */}
      <BottomSheet
        open={sheet === 'daily-report'}
        onClose={() => setSheet(null)}
        title="Submit Daily Work Report"
        subtitle={`${getIstDateString()} · Employee ${session.employee.employeeId}`}
        fullHeight
      >
        <form onSubmit={handleSubmitDailyReport} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Linked Assigned Task</label>
            <select
              value={reportTaskId}
              onChange={(e) => setReportTaskId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="">General Operations</option>
              {tasks.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.taskCode} — {t.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Work Completed Today *</label>
            <textarea
              rows={3}
              required
              value={reportWork}
              onChange={(e) => setReportWork(e.target.value)}
              placeholder="Detail today's completed deliverables..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Progress Percentage ({reportProgress}%)
            </label>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={reportProgress}
              onChange={(e) => setReportProgress(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Work Remaining</label>
            <input
              type="text"
              value={reportRemaining}
              onChange={(e) => setReportRemaining(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Issues / Challenges</label>
            <input
              type="text"
              value={reportChallenges}
              onChange={(e) => setReportChallenges(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Next Day Plan</label>
            <input
              type="text"
              value={reportNextPlan}
              onChange={(e) => setReportNextPlan(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm"
          >
            {submitting ? 'Submitting...' : 'Submit Daily Work Report'}
          </button>
        </form>
      </BottomSheet>

      {/* 5. Full-Height Apply Leave Bottom Sheet */}
      <BottomSheet
        open={sheet === 'apply-leave'}
        onClose={() => setSheet(null)}
        title="Apply for Leave"
        subtitle="Routed to your Team Leader and HR for approval"
        fullHeight
      >
        <form onSubmit={handleApplyLeave} className="space-y-4">
          <div className="flex justify-center">
            <ClaymationScene mode="leave-calendar" size={104} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Leave Type</label>
            <select
              value={leaveForm.leaveType}
              onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {LEAVE_TYPES.map((lt) => (
                <option key={lt} value={lt}>{lt}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">End Date *</label>
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Duration</label>
            <select
              value={leaveForm.durationType}
              onChange={(e) => setLeaveForm({ ...leaveForm, durationType: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="Full Day">Full Day</option>
              <option value="Half Day">Half Day</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <textarea
              rows={3}
              required
              value={leaveForm.reason}
              onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              placeholder="Private reason (hidden from unauthorised peers)"
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact During Leave</label>
            <input
              type="text"
              value={leaveForm.contactDuringLeave}
              onChange={(e) => setLeaveForm({ ...leaveForm, contactDuringLeave: e.target.value })}
              placeholder="Alternate phone or email"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-2xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm"
          >
            {submitting ? 'Submitting Request...' : 'Submit Leave Application'}
          </button>
        </form>
      </BottomSheet>

      {/* 6. Permission Request Bottom Sheet */}
      <BottomSheet
        open={sheet === 'apply-permission'}
        onClose={() => setSheet(null)}
        title="Request Short Permission"
        subtitle="Late arrival, early departure, or short break authorization"
      >
        <form onSubmit={handleApplyPermission} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Permission Type</label>
            <select
              value={permForm.permissionType}
              onChange={(e) => setPermForm({ ...permForm, permissionType: e.target.value })}
              className="w-full h-11 px-3 rounded-xl border border-slate-300 text-sm bg-white"
            >
              {PERMISSION_TYPES.map((pt) => (
                <option key={pt} value={pt}>{pt}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input
                type="date"
                required
                value={permForm.requestDate}
                onChange={(e) => setPermForm({ ...permForm, requestDate: e.target.value })}
                className="w-full h-10 px-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">From</label>
              <input
                type="time"
                required
                value={permForm.startTime}
                onChange={(e) => setPermForm({ ...permForm, startTime: e.target.value })}
                className="w-full h-10 px-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">To</label>
              <input
                type="time"
                required
                value={permForm.endTime}
                onChange={(e) => setPermForm({ ...permForm, endTime: e.target.value })}
                className="w-full h-10 px-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={permForm.reason}
              onChange={(e) => setPermForm({ ...permForm, reason: e.target.value })}
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-2xl bg-violet-700 hover:bg-violet-800 text-white font-semibold text-sm"
          >
            {submitting ? 'Submitting...' : 'Submit Permission Request'}
          </button>
        </form>
      </BottomSheet>

      {/* 7. Attendance Correction Bottom Sheet */}
      <BottomSheet
        open={sheet === 'correction'}
        onClose={() => setSheet(null)}
        title="Request Attendance Correction"
        subtitle="Direct editing is locked — HR reviews all correction requests"
      >
        <form onSubmit={handleSubmitCorrection} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Work Date</label>
              <input
                type="date"
                required
                value={corrForm.workDate}
                onChange={(e) => setCorrForm({ ...corrForm, workDate: e.target.value })}
                className="w-full h-10 px-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Punch In</label>
              <input
                type="time"
                required
                value={corrForm.requestedPunchIn}
                onChange={(e) => setCorrForm({ ...corrForm, requestedPunchIn: e.target.value })}
                className="w-full h-10 px-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Punch Out</label>
              <input
                type="time"
                required
                value={corrForm.requestedPunchOut}
                onChange={(e) => setCorrForm({ ...corrForm, requestedPunchOut: e.target.value })}
                className="w-full h-10 px-2 rounded-xl border border-slate-300 text-xs font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason *</label>
            <textarea
              rows={2}
              required
              value={corrForm.reason}
              onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })}
              placeholder="Explain missed punch or client site visit..."
              className="w-full p-3 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-2xl bg-blue-700 text-white font-semibold text-sm"
          >
            {submitting ? 'Submitting...' : 'Submit Correction Request'}
          </button>
        </form>
      </BottomSheet>

      {/* 8. Calendar Date Details Bottom Sheet */}
      <BottomSheet
        open={sheet === 'calendar-day' && selectedDay !== null}
        onClose={() => setSheet(null)}
        title={selectedDay ? `${selectedDay.date} · ${selectedDay.weekday}` : 'Date Details'}
        subtitle={selectedDay ? `Status: ${selectedDay.primaryStatus}` : ''}
      >
        {selectedDay && (
          <div className="space-y-4 text-xs">
            {selectedDay.attendance && (
              <div className="p-3.5 rounded-2xl bg-slate-50 space-y-1">
                <p className="font-semibold text-slate-900">Your Attendance</p>
                <p className="font-mono text-slate-700">
                  In: {formatIstClock(selectedDay.attendance.firstPunchInAt)} · Out:{' '}
                  {formatIstClock(selectedDay.attendance.lastPunchOutAt)} · Worked:{' '}
                  {formatDurationMinutes(selectedDay.attendance.totalWorkedMinutes)}
                </p>
              </div>
            )}
            {selectedDay.holidays.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#0B1B3B] text-white space-y-1">
                <p className="font-semibold">Official Holiday</p>
                {selectedDay.holidays.map((h) => (
                  <p key={h.id}>
                    {h.name} · {h.category}
                  </p>
                ))}
              </div>
            )}
            {selectedDay.leaves.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-700" />
                  <span>Approved Leaves (Privacy-Protected)</span>
                </p>
                {selectedDay.leaves.map((l) => (
                  <p key={l.id} className="text-slate-700">
                    <strong>{l.employeeName}</strong> · {l.leaveType} — {l.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* 9. Notifications Bottom Sheet */}
      <BottomSheet
        open={sheet === 'notifications'}
        onClose={() => setSheet(null)}
        title="Notifications"
        subtitle={`${unreadCount} unread updates`}
      >
        <div className="space-y-3">
          {notifications.length === 0 ? (
            <div className="py-6 flex justify-center">
              <ClaymationScene mode="notification-bell" size={80} caption="All caught up!" />
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div key={n.id} className="py-3">
                  <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* 10. Holidays Bottom Sheet */}
      <BottomSheet
        open={sheet === 'holidays'}
        onClose={() => setSheet(null)}
        title="Holidays & Weekly Offs"
        subtitle="Every Sunday is a weekly off · plus holidays declared by admin"
      >
        <div className="divide-y divide-slate-100">
          {upcomingDaysOff.map((h) => (
            <div key={h.key} className="py-3">
              <div className="flex items-center justify-between gap-2">
                <p className={`text-sm font-semibold ${h.isWeeklyOff ? 'text-slate-600' : 'text-[#0B1B3B]'}`}>
                  {h.name}
                </p>
                <span
                  className={`text-xs font-mono tabular-nums ${h.isWeeklyOff ? 'text-slate-500' : 'text-blue-700'}`}
                >
                  {h.date}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">{h.detail}</p>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* 11. Privacy & Consent Management Bottom Sheet */}
      <BottomSheet
        open={sheet === 'change-password'}
        onClose={() => setSheet(null)}
        title="Change Password"
        subtitle="Enter your old password, then choose a new one"
      >
        <ChangePasswordForm />
      </BottomSheet>

      <BottomSheet
        open={sheet === 'privacy-consent'}
        onClose={() => setSheet(null)}
        title="Policies & Data Consent"
        subtitle={`Policy v${session.settings.policyVersion} · Accepted ${session.employee.consentAccepted ? 'Yes' : 'Pending'}`}
        footer={
          <button
            type="button"
            disabled={submitting}
            onClick={handleSavePrivacyConsent}
            className="w-full min-h-[46px] rounded-2xl bg-blue-700 text-white text-sm font-semibold"
          >
            Save Preferences
          </button>
        }
      >
        <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
          <p>
            Sakith Harvan Technologies collects only employment identification, hashed mobile numbers, server-verified attendance timestamps, task updates, and leave requests for operational management.
          </p>
          <p>
            Attendance and audit logs are retained for {session.settings.retentionDays} days in accordance with company compliance standards.
          </p>
          <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200">
            <input
              type="checkbox"
              checked={analyticsConsent}
              onChange={(e) => setAnalyticsConsent(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            <span>Optional workspace usage analytics (can be withdrawn anytime)</span>
          </label>
        </div>
      </BottomSheet>
    </div>
  );
}
