import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck2,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  Smartphone,
  Timer,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { apiRequest, subscribeRealtime } from '../../lib/api';
import type {
  AnnouncementItem,
  AttendanceCorrection,
  AttendanceRecord,
  AuditLogItem,
  DailyReportItem,
  Employee,
  HolidayItem,
  LeaveRequestItem,
  NotPunchedInCandidate,
  NotificationItem,
  OverviewPayload,
  PermissionRequestItem,
  RoleItem,
  SessionContextPayload,
  TaskItem,
  TeamItem,
} from '../../types/workspace';
import { ShtBrandMark } from '../brand/ShtBrandMark';
import { ShtWebsiteFooter } from '../brand/ShtWebsiteFooter';
import { ClaymationScene, type ClaySceneMode } from '../clay/ClaymationScene';
import { ClayModuleTransition } from '../clay/ClayModuleTransition';
import { ChangePasswordForm } from '../auth/ChangePasswordForm';
import { BottomSheet } from '../ui/BottomSheet';
import { AdminOverviewView } from './AdminOverviewView';
import { AdminEmployeesView } from './AdminEmployeesView';
import { AdminRolesView, AdminTeamsView } from './AdminTeamsAndRolesView';
import { AdminDailyReportsView, AdminTasksView } from './AdminTasksAndReportsView';
import {
  AdminAttendanceView,
  AdminHolidaysView,
  AdminLeavesView,
  AdminPermissionsView,
} from './AdminAttendanceLeaveView';
import {
  AdminAuditLogsView,
  AdminCalendarView,
  AdminNotificationsView,
  AdminReportsView,
  AdminSettingsView,
} from './AdminCalendarReportsSettingsView';

interface AdminDashboardProps {
  session: SessionContextPayload;
  onSwitchToMobile: () => void;
  onLogout: () => void;
}

// Exact 15 Sidebar Navigation Modules specified in Section 15 — each paired with an animated real claymation scene
const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, clay: 'admin-overview' as ClaySceneMode, subtitle: 'Real-time workforce metrics, attendance trends, and pending queues' },
  { id: 'employees', label: 'Employee Management', icon: Users, clay: 'employees' as ClaySceneMode, subtitle: 'Current members, staff shutdown archive, past records, and retrieval' },
  { id: 'roles', label: 'Roles & Permissions', icon: Shield, clay: 'roles' as ClaySceneMode, subtitle: 'Role-based access controls across Super Admin, HR, Leaders, and Staff' },
  { id: 'teams', label: 'Team Management', icon: UsersRound, clay: 'teams' as ClaySceneMode, subtitle: 'Organisational squads, team leaders, and member assignments' },
  { id: 'tasks', label: 'Task Management', icon: CheckSquare, clay: 'tasks' as ClaySceneMode, subtitle: 'Assign deliverables, track progress percentages, and approve reviews' },
  { id: 'attendance', label: 'Attendance Management', icon: Clock, clay: 'attendance' as ClaySceneMode, subtitle: 'Server-verified IST punch logs and attendance correction approvals' },
  { id: 'daily-reports', label: 'Daily Work Reports', icon: FileText, clay: 'daily-reports' as ClaySceneMode, subtitle: 'End-of-day updates submitted by active team members' },
  { id: 'leaves', label: 'Leave Management', icon: CalendarCheck2, clay: 'leaves' as ClaySceneMode, subtitle: 'Review leave applications with hierarchy-enforced approval controls' },
  { id: 'permissions', label: 'Permission Management', icon: Timer, clay: 'permissions' as ClaySceneMode, subtitle: 'Approve short-duration late arrival or early departure requests' },
  { id: 'holidays', label: 'Holiday Management', icon: Calendar, clay: 'holidays' as ClaySceneMode, subtitle: 'Organisation-wide and team-specific holiday schedules' },
  { id: 'calendar', label: 'Organisation Calendar', icon: Calendar, clay: 'calendar' as ClaySceneMode, subtitle: 'Unified monthly view of attendance, leaves, and holidays' },
  { id: 'notifications', label: 'Notifications', icon: Bell, clay: 'notifications' as ClaySceneMode, subtitle: 'Broadcast announcements and review real-time workspace alerts' },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3, clay: 'reports' as ClaySceneMode, subtitle: 'Export attendance, task, leave, and directory summaries as CSV or PDF' },
  { id: 'audit-logs', label: 'Audit Logs', icon: Activity, clay: 'audit-logs' as ClaySceneMode, subtitle: 'Immutable governance trail of administrative actions and security events' },
  { id: 'settings', label: 'Settings', icon: Settings, clay: 'settings' as ClaySceneMode, subtitle: 'Configure default IST shifts, grace periods, deadlines, and retention rules' },
] as const;

type NavId = (typeof NAV_ITEMS)[number]['id'];

export function AdminDashboard({ session, onSwitchToMobile, onLogout }: AdminDashboardProps) {
  const [activeNav, setActiveNav] = useState<NavId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [notPunchedIn, setNotPunchedIn] = useState<NotPunchedInCandidate[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrection[]>([]);
  const [dailyReports, setDailyReports] = useState<DailyReportItem[]>([]);
  const [missingReports, setMissingReports] = useState<Employee[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequestItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionRequestItem[]>([]);
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [settings, setSettings] = useState(session.settings);

  const isSuperAdmin = session.employee.roleSlug === 'super_admin';
  const isAdminOrHr = isSuperAdmin || session.employee.roleSlug === 'admin_hr';

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [
        ovRes,
        empRes,
        roleRes,
        teamRes,
        taskRes,
        attRes,
        corrRes,
        repRes,
        leaveRes,
        permRes,
        holRes,
        notifRes,
        annRes,
        setRes,
      ] = await Promise.all([
        apiRequest<OverviewPayload>('/api/dashboard/overview'),
        apiRequest<{ employees: Employee[] }>('/api/employees'),
        apiRequest<{ roles: RoleItem[] }>('/api/roles'),
        apiRequest<{ teams: TeamItem[] }>('/api/teams'),
        apiRequest<{ tasks: TaskItem[] }>('/api/tasks'),
        apiRequest<{ records: AttendanceRecord[]; notPunchedInCandidates?: NotPunchedInCandidate[] }>('/api/attendance'),
        apiRequest<{ corrections: AttendanceCorrection[] }>('/api/attendance/corrections'),
        apiRequest<{ reports: DailyReportItem[]; missingSubmissions: Employee[] }>('/api/daily-reports'),
        apiRequest<{ leaves: LeaveRequestItem[] }>('/api/leaves'),
        apiRequest<{ permissions: PermissionRequestItem[] }>('/api/permissions'),
        apiRequest<{ holidays: HolidayItem[] }>('/api/holidays'),
        apiRequest<{ notifications: NotificationItem[] }>('/api/notifications'),
        apiRequest<{ announcements: AnnouncementItem[] }>('/api/announcements'),
        apiRequest<{ settings: typeof settings }>('/api/settings'),
      ]);

      setOverview(ovRes);
      setEmployees(empRes.employees);
      setRoles(roleRes.roles);
      setTeams(teamRes.teams);
      setTasks(taskRes.tasks);
      setAttendanceRecords(attRes.records);
      setNotPunchedIn(attRes.notPunchedInCandidates ?? ovRes.notPunchedInCandidates ?? []);
      setCorrections(corrRes.corrections);
      setDailyReports(repRes.reports);
      setMissingReports(repRes.missingSubmissions);
      setLeaves(leaveRes.leaves);
      setPermissions(permRes.permissions);
      setHolidays(holRes.holidays);
      setNotifications(notifRes.notifications);
      setAnnouncements(annRes.announcements);
      if (setRes.settings) setSettings(setRes.settings);

      if (isAdminOrHr) {
        const auditRes = await apiRequest<{ logs: AuditLogItem[] }>('/api/audit-logs');
        setAuditLogs(auditRes.logs);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to sync admin workspace data.');
    } finally {
      setLoading(false);
    }
  }, [isAdminOrHr]);

  useEffect(() => {
    loadAll();
    const unsub = subscribeRealtime(() => {
      loadAll();
    });
    return unsub;
  }, [loadAll]);

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const visibleNav = NAV_ITEMS.filter((item) => {
    if (session.employee.roleSlug === 'team_leader') {
      return !['roles', 'audit-logs', 'settings'].includes(item.id);
    }
    return true;
  });

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeNav) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen w-full bg-slate-50 flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Deep Navy Enterprise Sidebar (260px) */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-[264px] shrink-0 bg-[#0B1B3B] text-white flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <ShtBrandMark size="sm" variant="dark" showTagline />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 text-blue-200 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Admin Navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveNav(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors text-left ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'notifications' && unreadNotifs > 0 && (
                  <span className="text-[11px] font-mono font-bold text-blue-200 tabular-nums">
                    {unreadNotifs}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={onSwitchToMobile}
            className="w-full h-10 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4 text-blue-300" />
            <span>Open Staff Mobile App</span>
          </button>
          <div className="px-2 py-1 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-white truncate">{session.employee.fullName}</p>
              <p className="text-[11px] text-blue-200/75 font-mono truncate">
                {session.employee.employeeId} ·{' '}
                {session.employee.roleSlug === 'super_admin'
                  ? 'Super Admin'
                  : session.employee.roleSlug === 'admin_hr'
                    ? 'Admin / HR'
                    : session.employee.roleSlug === 'team_leader'
                      ? 'Team Leader'
                      : 'Staff'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowChangePassword(true)}
              aria-label="Change password"
              title="Change password"
              className="p-2 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white shrink-0 ml-auto"
            >
              <KeyRound className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              title="Sign out"
              className="p-2 rounded-lg hover:bg-white/10 text-blue-200 hover:text-white shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 truncate">
                Sakith Harvan Technologies / Admin Dashboard
              </p>
              <h1 className="font-display font-bold text-lg text-[#0B1B3B] leading-tight truncate">
                {currentNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveNav('notifications')}
              aria-label="View notifications"
              className="min-h-[40px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Bell className="w-4 h-4 text-blue-700" />
              <span className="tabular-nums">{unreadNotifs}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('reports')}
              className="hidden sm:inline-flex min-h-[40px] px-3.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold items-center gap-1.5 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Reports</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto relative">
          {/* Text-free pure-emotion claymation transition when shifting between modules */}
          <ClayModuleTransition transitionKey={activeNav} scope="container" />

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between">
              <span>{error}</span>
              <button type="button" onClick={loadAll} className="font-semibold underline">
                Retry
              </button>
            </div>
          )}

          {/* Cardless animated real claymation companion for every module */}
          {activeNav !== 'overview' && (
            <div
              key={`header-${activeNav}`}
              className="mb-5 pb-4 border-b border-slate-200/80 flex items-center gap-4 animate-clay-module-reveal"
            >
              <ClaymationScene mode={currentNavMeta.clay} size={84} surface="light" />
              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg text-[#0B1B3B] leading-tight">
                  {currentNavMeta.label}
                </h2>
                <p className="text-xs text-slate-500 mt-1">{currentNavMeta.subtitle}</p>
              </div>
            </div>
          )}

          <div key={activeNav} className="animate-clay-module-reveal">
            {activeNav === 'overview' && (
              <AdminOverviewView
                data={overview}
                loading={loading}
                onNavigate={(sec) => setActiveNav(sec as NavId)}
              />
            )}
          {activeNav === 'employees' && (
            <AdminEmployeesView
              employees={employees}
              teams={teams}
              roles={roles}
              loading={loading}
              canManage={isAdminOrHr}
              currentEmployeeId={session.employee.id}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'roles' && (
            <AdminRolesView roles={roles} isSuperAdmin={isSuperAdmin} onRefresh={loadAll} />
          )}
          {activeNav === 'teams' && (
            <AdminTeamsView
              teams={teams}
              employees={employees.filter((e) => e.status !== 'Shutdown')}
              canManage={isAdminOrHr}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'tasks' && (
            <AdminTasksView
              tasks={tasks}
              employees={employees.filter((e) => e.status !== 'Shutdown')}
              teams={teams}
              loading={loading}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'attendance' && (
            <AdminAttendanceView
              records={attendanceRecords}
              notPunchedIn={notPunchedIn}
              corrections={corrections}
              employees={employees}
              canApprove={isAdminOrHr}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'daily-reports' && (
            <AdminDailyReportsView
              reports={dailyReports}
              missingSubmissions={missingReports}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'leaves' && (
            <AdminLeavesView
              leaves={leaves}
              currentEmployeeId={session.employee.id}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'permissions' && (
            <AdminPermissionsView
              permissions={permissions}
              currentEmployeeId={session.employee.id}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'holidays' && (
            <AdminHolidaysView
              holidays={holidays}
              teams={teams}
              canManage={isAdminOrHr}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'calendar' && <AdminCalendarView employees={employees} teams={teams} />}
          {activeNav === 'notifications' && (
            <AdminNotificationsView
              notifications={notifications}
              announcements={announcements}
              teams={teams}
              onRefresh={loadAll}
            />
          )}
          {activeNav === 'reports' && <AdminReportsView />}
          {activeNav === 'audit-logs' && <AdminAuditLogsView logs={auditLogs} />}
            {activeNav === 'settings' && (
              <AdminSettingsView settings={settings} isSuperAdmin={isSuperAdmin} onSaved={loadAll} />
            )}
          </div>
        </main>
        <ShtWebsiteFooter variant="light" />
      </div>

      <BottomSheet
        open={showChangePassword}
        onClose={() => setShowChangePassword(false)}
        title="Change Password"
        subtitle="Enter your old password, then choose a new one"
      >
        <ChangePasswordForm />
      </BottomSheet>
    </div>
  );
}
