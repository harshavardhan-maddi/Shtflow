import { useEffect, useState } from 'react';
import { Bell, Download, FileSpreadsheet, Printer, Save, Send } from 'lucide-react';
import { apiRequest, downloadReportFile } from '../../lib/api';
import { getIstDateString } from '../../utils/workforce';
import type {
  AnnouncementItem,
  AuditLogItem,
  CalendarDayItem,
  Employee,
  NotificationItem,
  OrganisationSettings,
  TeamItem,
} from '../../types/workspace';
import { CalendarView } from '../shared/CalendarView';

export function AdminCalendarView({
  employees,
  teams,
}: {
  employees: Employee[];
  teams: TeamItem[];
}) {
  const [month, setMonth] = useState(getIstDateString().slice(0, 7));
  const [employeeId, setEmployeeId] = useState('');
  const [teamId, setTeamId] = useState('');
  const [department, setDepartment] = useState('');
  const [days, setDays] = useState<CalendarDayItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<CalendarDayItem | null>(null);

  const departments = Array.from(new Set(employees.map((e) => e.department))).sort();

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ month, scope: 'org' });
    if (employeeId) params.set('employeeId', employeeId);
    if (teamId) params.set('teamId', teamId);
    if (department) params.set('department', department);
    apiRequest<{ days: CalendarDayItem[] }>(`/api/calendar?${params.toString()}`)
      .then((res) => {
        if (active) setDays(res.days);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [month, employeeId, teamId, department]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <select
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          aria-label="Filter calendar by employee"
          className="h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
        >
          <option value="">All Employees (Personal/Org)</option>
          {employees.map((e) => (
            <option key={e.id} value={String(e.id)}>
              {e.fullName} ({e.employeeId})
            </option>
          ))}
        </select>
        <select
          value={teamId}
          onChange={(e) => setTeamId(e.target.value)}
          aria-label="Filter calendar by team"
          className="h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
        >
          <option value="">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={String(t.id)}>{t.name}</option>
          ))}
        </select>
        <select
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          aria-label="Filter calendar by department"
          className="h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <CalendarView
            month={month}
            days={days}
            loading={loading}
            onMonthChange={setMonth}
            onSelectDay={setSelectedDay}
            selectedDate={selectedDay?.date}
          />
        </div>
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 h-fit">
          <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
            {selectedDay ? `${selectedDay.date} (${selectedDay.weekday})` : 'Select a Calendar Date'}
          </h3>
          {!selectedDay ? (
            <p className="text-xs text-slate-500">
              Click any date cell to inspect attendance logs, approved leaves, permissions, and official holidays.
            </p>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <p className="font-semibold text-slate-700">Primary Classification</p>
                <p className="text-slate-900 mt-0.5">{selectedDay.primaryStatus}</p>
              </div>
              {selectedDay.holidays.length > 0 && (
                <div>
                  <p className="font-semibold text-slate-700">Holidays</p>
                  {selectedDay.holidays.map((h) => (
                    <p key={h.id} className="text-[#0B1B3B] font-medium mt-0.5">
                      {h.name} · {h.category}
                    </p>
                  ))}
                </div>
              )}
              <div>
                <p className="font-semibold text-slate-700">Approved Leaves ({selectedDay.leaves.length})</p>
                {selectedDay.leaves.length === 0 ? (
                  <p className="text-slate-500 mt-0.5">No approved leaves on this date.</p>
                ) : (
                  selectedDay.leaves.map((l) => (
                    <p key={l.id} className="text-slate-800 mt-1">
                      <strong>{l.employeeName}</strong> · {l.leaveType} — {l.reason}
                    </p>
                  ))
                )}
              </div>
              <div>
                <p className="font-semibold text-slate-700">
                  Team / Org Attendance ({selectedDay.teamAttendance.length})
                </p>
                <div className="space-y-1 mt-1 max-h-56 overflow-y-auto">
                  {selectedDay.teamAttendance.map((ta, i) => (
                    <div key={i} className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-800">{ta.employeeName}</span>
                      <span className="font-mono text-slate-600">{ta.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export function AdminNotificationsView({
  notifications,
  announcements,
  teams,
  onRefresh,
}: {
  notifications: NotificationItem[];
  announcements: AnnouncementItem[];
  teams: TeamItem[];
  onRefresh: () => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState('All');
  const [targetTeamId, setTargetTeamId] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [sent, setSent] = useState('');

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/announcements', {
      method: 'POST',
      body: JSON.stringify({
        title,
        body,
        audience,
        targetTeamId: audience === 'Team' && targetTeamId ? Number(targetTeamId) : null,
        priority,
      }),
    });
    setTitle('');
    setBody('');
    setSent('Announcement broadcast to all targeted staff in real time.');
    await onRefresh();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 space-y-4">
        <form onSubmit={handlePublish} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-display font-semibold text-base text-[#0B1B3B]">Broadcast Announcement</h3>
          {sent && <p className="text-xs text-emerald-700 font-medium">{sent}</p>}
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Announcement headline"
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
          />
          <textarea
            rows={3}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write official notice for Sakith Harvan Technologies staff..."
            className="w-full p-3 rounded-lg border border-slate-300 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="All">All Staff</option>
              <option value="Team">Specific Team</option>
              <option value="Admins">Admins Only</option>
            </select>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="Normal">Normal Priority</option>
              <option value="High">High Priority</option>
            </select>
          </div>
          {audience === 'Team' && (
            <select
              value={targetTeamId}
              onChange={(e) => setTargetTeamId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="">Select Team</option>
              {teams.map((t) => (
                <option key={t.id} value={String(t.id)}>{t.name}</option>
              ))}
            </select>
          )}
          <button
            type="submit"
            className="w-full h-10 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Publish & Notify Staff</span>
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display font-semibold text-sm text-[#0B1B3B]">Recent Announcements</h3>
          <div className="divide-y divide-slate-100">
            {announcements.map((a) => (
              <div key={a.id} className="py-2.5">
                <p className="text-sm font-semibold text-slate-900">{a.title}</p>
                <p className="text-xs text-slate-600 mt-0.5">{a.body}</p>
                <p className="text-[11px] text-slate-400 mt-1">Audience: {a.audience} · {a.priority}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-display font-semibold text-base text-[#0B1B3B] flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-700" />
            <span>Your Activity Notifications</span>
          </h3>
          <button
            type="button"
            onClick={async () => {
              await apiRequest('/api/notifications/read-all', { method: 'POST' });
              await onRefresh();
            }}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            Mark All Read
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {notifications.map((n) => (
            <div key={n.id} className={`py-3 ${n.isRead ? 'opacity-70' : ''}`}>
              <p className="text-sm font-semibold text-slate-900">{n.title}</p>
              <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminReportsView() {
  const [reportType, setReportType] = useState<'employees' | 'attendance' | 'tasks' | 'leaves' | 'teams'>('attendance');
  const [reportData, setReportData] = useState<{ headers: string[]; rows: Array<Array<string | number>> } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ headers: string[]; rows: Array<Array<string | number>> }>(
      `/api/reports/export?type=${reportType}&format=json`,
    )
      .then((res) => {
        if (active) setReportData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportType]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['employees', 'attendance', 'tasks', 'leaves', 'teams'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setReportType(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                reportType === t ? 'bg-white text-[#0B1B3B] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t} Report
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadReportFile(reportType, 'csv')}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => downloadReportFile(reportType, 'excel')}
            className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Excel</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg bg-[#0B1B3B] hover:bg-[#132B5C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="font-display font-semibold text-base text-[#0B1B3B] capitalize">
            Sakith Harvan Technologies — {reportType} Report
          </h3>
          <p className="text-xs text-slate-500">Live PostgreSQL export · Timezone: Asia/Kolkata</p>
        </div>
        {loading || !reportData ? (
          <div className="p-8 text-xs text-slate-500">Generating report...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-3 px-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/60">
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-2.5 px-4 text-slate-800 tabular-nums">
                        {String(cell ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function AdminAuditLogsView({ logs }: { logs: AuditLogItem[] }) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Actor</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Entity</th>
              <th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/70">
                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                  {new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </td>
                <td className="py-2.5 px-4 font-medium text-slate-900">
                  {log.actorName} <span className="text-slate-400">({log.actorRole})</span>
                </td>
                <td className="py-2.5 px-4 font-mono font-semibold text-blue-800">{log.action}</td>
                <td className="py-2.5 px-4 text-slate-700">
                  {log.entityType} {log.entityId ? `#${log.entityId}` : ''}
                </td>
                <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-xs truncate">
                  {log.detailsJson}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminSettingsView({
  settings,
  isSuperAdmin,
  onSaved,
}: {
  settings: OrganisationSettings;
  isSuperAdmin: boolean;
  onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState(settings);
  const [savedMsg, setSavedMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      await apiRequest('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setSavedMsg('Organisation rules saved and applied immediately across all apps.');
      await onSaved();
    } catch (err: unknown) {
      setSavedMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5">
      <div>
        <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
          Organisation Work Hours & Policy Configuration
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Default Timezone: {settings.timezone} · Policy Version: {settings.policyVersion}
        </p>
      </div>

      {savedMsg && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Default Shift Start (IST)</label>
          <input
            type="time"
            disabled={!isSuperAdmin}
            value={form.defaultShiftStart}
            onChange={(e) => setForm({ ...form, defaultShiftStart: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Default Shift End (IST)</label>
          <input
            type="time"
            disabled={!isSuperAdmin}
            value={form.defaultShiftEnd}
            onChange={(e) => setForm({ ...form, defaultShiftEnd: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Late Grace Period (Minutes)</label>
          <input
            type="number"
            disabled={!isSuperAdmin}
            min={0}
            max={90}
            value={form.gracePeriodMinutes}
            onChange={(e) => setForm({ ...form, gracePeriodMinutes: Number(e.target.value) })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Absence Evaluation Deadline (IST)</label>
          <input
            type="time"
            disabled={!isSuperAdmin}
            value={form.absenceDeadlineTime}
            onChange={(e) => setForm({ ...form, absenceDeadlineTime: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Half-Day Threshold (Hours)</label>
          <input
            type="number"
            disabled={!isSuperAdmin}
            min={2}
            max={6}
            value={form.halfDayThresholdHours}
            onChange={(e) => setForm({ ...form, halfDayThresholdHours: Number(e.target.value) })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Leave Approval Hierarchy</label>
          <select
            disabled={!isSuperAdmin}
            value={form.leaveApprovalHierarchy}
            onChange={(e) => setForm({ ...form, leaveApprovalHierarchy: e.target.value })}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
          >
            <option value="team_leader_then_admin">Team Leader Review → HR / Admin Final Approval</option>
            <option value="admin_only">HR / Admin Approval Only</option>
            <option value="team_leader_final">Team Leader Final Approval</option>
          </select>
        </div>
      </div>

      {isSuperAdmin ? (
        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate-500">Only Super Admin can modify organisation-wide settings.</p>
      )}
    </form>
  );
}
