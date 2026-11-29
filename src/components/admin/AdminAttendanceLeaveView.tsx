import { useState } from 'react';
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Download, PartyPopper, Trash2, X } from 'lucide-react';
import { apiRequest, downloadReportFile } from '../../lib/api';
import { formatDurationMinutes, formatIstClock, getIstDateString } from '../../utils/workforce';
import type {
  AttendanceCorrection,
  AttendanceRecord,
  Employee,
  HolidayItem,
  LeaveRequestItem,
  NotPunchedInCandidate,
  PermissionRequestItem,
  TeamItem,
} from '../../types/workspace';

export function AdminAttendanceView({
  records,
  notPunchedIn,
  corrections,
  employees,
  canApprove,
  onRefresh,
}: {
  records: AttendanceRecord[];
  notPunchedIn: NotPunchedInCandidate[];
  corrections: AttendanceCorrection[];
  employees: Employee[];
  canApprove: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [dateFilter, setDateFilter] = useState('');
  const [empFilter, setEmpFilter] = useState('');
  const [notice, setNotice] = useState('');

  const filtered = records.filter((r) => {
    if (dateFilter && r.workDate !== dateFilter) return false;
    if (empFilter && String(r.employeeId) !== empFilter) return false;
    return true;
  });

  const currentlyWorking = records.filter((r) => r.isCurrentlyWorking).length;
  const lateCount = filtered.filter((r) => r.status === 'Late').length;
  const avgMins =
    filtered.length > 0
      ? Math.round(filtered.reduce((s, r) => s + r.totalWorkedMinutes, 0) / filtered.length)
      : 0;

  const handleReviewCorrection = async (id: number, status: 'Approved' | 'Rejected') => {
    setNotice('');
    try {
      await apiRequest(`/api/attendance/corrections/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Correction request #${id} ${status.toLowerCase()}.`);
      await onRefresh();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Unable to process correction.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Currently Punched In</p>
          <p className="font-display text-2xl font-bold text-blue-700 tabular-nums mt-1">{currentlyWorking}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Not Punched In Today</p>
          <p className={`font-display text-2xl font-bold tabular-nums mt-1 ${notPunchedIn.length > 0 ? 'text-orange-700' : 'text-emerald-700'}`}>
            {notPunchedIn.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Late Arrivals</p>
          <p className="font-display text-2xl font-bold text-orange-700 tabular-nums mt-1">{lateCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Avg Working Duration</p>
          <p className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {formatDurationMinutes(avgMins)}
          </p>
        </div>
      </div>

      {/* Candidates Not Punched In Yet Today */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
              Candidates Not Punched In Today ({notPunchedIn.length})
            </h3>
            <p className="text-xs text-slate-500">
              Active members who have not recorded a punch-in yet today (Asia/Kolkata)
            </p>
          </div>
        </div>
        {notPunchedIn.length === 0 ? (
          <p className="px-5 py-6 text-xs text-slate-500 text-center">
            {employees.filter((e) => e.status !== 'Inactive' && e.status !== 'Shutdown').length === 0
              ? 'No active candidates added yet.'
              : 'All active candidates have punched in or have an approved leave today.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Candidate</th>
                  <th className="py-3 px-4">Department & Team</th>
                  <th className="py-3 px-4">Shift (IST)</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {notPunchedIn.map((cand) => (
                  <tr key={cand.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{cand.fullName}</p>
                      <p className="text-[11px] font-mono text-slate-500">
                        {cand.employeeId} · {cand.designation}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      <p>{cand.department}</p>
                      <p className="text-[11px] text-slate-500">{cand.teamName}</p>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                      {cand.shiftStartTime} – {cand.shiftEndTime}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                      {cand.mobileMasked}
                    </td>
                    <td className="py-3 px-4 font-semibold">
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

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter attendance by date"
            className="h-10 px-3 rounded-lg border border-slate-300 text-xs font-mono"
          />
          <select
            value={empFilter}
            onChange={(e) => setEmpFilter(e.target.value)}
            aria-label="Filter attendance by employee"
            className="h-10 px-3 rounded-lg border border-slate-300 text-xs bg-white"
          >
            <option value="">All Employees</option>
            {employees.map((e) => (
              <option key={e.id} value={String(e.id)}>
                {e.fullName} ({e.employeeId})
              </option>
            ))}
          </select>
          {(dateFilter || empFilter) && (
            <button
              type="button"
              onClick={() => {
                setDateFilter('');
                setEmpFilter('');
              }}
              className="text-xs text-blue-700 font-medium hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => downloadReportFile('attendance', 'csv')}
          className="h-10 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export Attendance CSV</span>
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">{notice}</div>
      )}

      {/* Attendance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Date (IST)</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Punch In</th>
                <th className="py-3 px-4">Punch Out</th>
                <th className="py-3 px-4">Worked</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">{rec.workDate}</td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900 text-xs">{rec.employeeName}</p>
                    <p className="text-[11px] font-mono text-slate-500">{rec.employeeCode} · {rec.department}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                    {formatIstClock(rec.firstPunchInAt)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                    {rec.isCurrentlyWorking ? 'Active Session' : formatIstClock(rec.lastPunchOutAt)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700">
                    {formatDurationMinutes(rec.totalWorkedMinutes)}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold">
                    <span
                      className={
                        rec.status === 'Present'
                          ? 'text-emerald-700'
                          : rec.status === 'Partial'
                            ? 'text-blue-900'
                            : rec.status === 'Late'
                            ? 'text-orange-700'
                            : rec.status === 'Absent'
                              ? 'text-red-700'
                              : 'text-blue-700'
                      }
                    >
                      {rec.status}
                    </span>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    No attendance records yet. Attendance entries will appear once staff members are added and punch in.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendance Correction Requests */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
          Attendance Correction Requests ({corrections.length})
        </h3>
        {corrections.length === 0 ? (
          <p className="text-xs text-slate-500">No correction requests submitted.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {corrections.map((c) => (
              <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900">
                    {c.employeeName} ({c.employeeCode}) · <span className="font-mono">{c.workDate}</span>
                  </p>
                  <p className="text-xs text-slate-600">
                    Requested {c.requestedPunchIn} – {c.requestedPunchOut} · Reason: {c.reason}
                  </p>
                </div>
                {c.status === 'Pending' && canApprove ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewCorrection(c.id, 'Approved')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewCorrection(c.id, 'Rejected')}
                      className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-slate-600">{c.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function AdminLeavesView({
  leaves,
  currentEmployeeId,
  onRefresh,
}: {
  leaves: LeaveRequestItem[];
  currentEmployeeId: number;
  onRefresh: () => Promise<void>;
}) {
  const [notice, setNotice] = useState('');
  const [commentById, setCommentById] = useState<Record<number, string>>({});

  const handleDecision = async (id: number, action: 'Approved' | 'Rejected') => {
    setNotice('');
    try {
      await apiRequest(`/api/leaves/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ action, comment: commentById[id] || '' }),
      });
      setNotice(`Leave request #${id} processed successfully.`);
      await onRefresh();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Unable to process leave decision.');
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900">
          {notice}
        </div>
      )}
      <div className="space-y-3">
        {leaves.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
            No leave requests submitted yet.
          </div>
        ) : (
          leaves.map((l) => {
            const isSelf = l.employeeId === currentEmployeeId;
            const canReview = ['Pending', 'Under Review'].includes(l.status) && !isSelf;
            return (
              <article key={l.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display font-semibold text-sm text-[#0B1B3B]">
                      {l.employeeName} <span className="font-mono text-slate-500">({l.employeeCode})</span> · {l.leaveType}
                    </h3>
                    <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {l.startDate} to {l.endDate} · {l.durationType} · Team Leader stage: {l.teamLeaderDecision || 'Pending'}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      l.status === 'Approved'
                        ? 'text-emerald-700'
                        : l.status === 'Rejected'
                          ? 'text-red-700'
                          : 'text-orange-700'
                    }`}
                  >
                    {l.status}
                  </span>
                </div>
                <p className="text-xs text-slate-700">Reason: {l.reason}</p>
                {canReview && (
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={commentById[l.id] ?? ''}
                      onChange={(e) => setCommentById({ ...commentById, [l.id]: e.target.value })}
                      placeholder="Optional approval/rejection note..."
                      className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleDecision(l.id, 'Approved')}
                      className="h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Approve / Recommend
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDecision(l.id, 'Rejected')}
                      className="h-9 px-4 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                )}
                {isSelf && ['Pending', 'Under Review'].includes(l.status) && (
                  <p className="text-[11px] text-slate-500">
                    Self-approval is disabled by security policy. Another authorised reviewer must approve.
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}

export function AdminPermissionsView({
  permissions,
  currentEmployeeId,
  onRefresh,
}: {
  permissions: PermissionRequestItem[];
  currentEmployeeId: number;
  onRefresh: () => Promise<void>;
}) {
  const [notice, setNotice] = useState('');

  const handleReview = async (id: number, status: 'Approved' | 'Rejected') => {
    setNotice('');
    try {
      await apiRequest(`/api/permissions/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Permission request #${id} marked ${status}.`);
      await onRefresh();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Unable to review permission.');
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">{notice}</div>
      )}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {permissions.length === 0 ? (
          <p className="p-10 text-center text-xs text-slate-500">No permission requests submitted yet.</p>
        ) : (
          permissions.map((p) => (
            <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-900">
                  {p.employeeName} ({p.employeeCode}) · {p.permissionType}
                </p>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  {p.requestDate} · {p.startTime} – {p.endTime}
                </p>
                <p className="text-xs text-slate-700">{p.reason}</p>
              </div>
              {p.status === 'Pending' && p.employeeId !== currentEmployeeId ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleReview(p.id, 'Approved')}
                    className="h-9 px-3.5 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReview(p.id, 'Rejected')}
                    className="h-9 px-3.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold"
                  >
                    Reject
                  </button>
                </div>
              ) : (
                <span className="text-xs font-semibold text-violet-700">{p.status}</span>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

const PICKER_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function AdminHolidaysView({
  holidays,
  canManage,
  onRefresh,
}: {
  holidays: HolidayItem[];
  teams?: TeamItem[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
}) {
  const today = getIstDateString();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [isFestival, setIsFestival] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const holidayByDate = new Map(holidays.map((h) => [h.holidayDate, h]));
  const [year, monthNum] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const leadingBlanks = new Date(Date.UTC(year, monthNum - 1, 1)).getUTCDay();
  const monthLabel = new Date(Date.UTC(year, monthNum - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const toggleDate = (date: string) => {
    setSelectedDates((prev) =>
      prev.includes(date) ? prev.filter((d) => d !== date) : [...prev, date].sort(),
    );
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedDates.length === 0) {
      setFeedback({ tone: 'error', text: 'Select at least one date on the calendar.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await apiRequest('/api/holidays', {
        method: 'POST',
        body: JSON.stringify({ holidayDates: selectedDates, reason, isFestival }),
      });
      setFeedback({
        tone: 'ok',
        text: `${reason} declared for ${selectedDates.length} day${selectedDates.length > 1 ? 's' : ''}.`,
      });
      setSelectedDates([]);
      setReason('');
      setIsFestival(false);
      await onRefresh();
    } catch (err: unknown) {
      setFeedback({ tone: 'error', text: err instanceof Error ? err.message : 'Failed to declare holiday.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    await apiRequest(`/api/holidays/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {canManage && (
        <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="font-display font-semibold text-base text-[#0B1B3B]">Declare Holidays</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Tap the dates to select them, enter the reason, and save. Festival holidays greet every employee on
              the day.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Date picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(month, -1))}
                  aria-label="Previous month"
                  className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <p className="text-sm font-semibold text-[#0B1B3B]">{monthLabel}</p>
                <button
                  type="button"
                  onClick={() => setMonth(shiftMonth(month, 1))}
                  aria-label="Next month"
                  className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500">
                {PICKER_WEEKDAYS.map((w) => (
                  <span key={w}>{w}</span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: leadingBlanks }).map((_, i) => (
                  <span key={`blank-${i}`} aria-hidden="true" />
                ))}
                {Array.from({ length: daysInMonth }, (_, i) => {
                  const day = i + 1;
                  const date = `${month}-${String(day).padStart(2, '0')}`;
                  const isSelected = selectedDates.includes(date);
                  const existing = holidayByDate.get(date);
                  const isSunday = new Date(Date.UTC(year, monthNum - 1, day)).getUTCDay() === 0;
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => toggleDate(date)}
                      aria-pressed={isSelected}
                      title={
                        existing
                          ? `Already a holiday: ${existing.name}`
                          : isSunday
                            ? `${date} · Sunday weekly off (already a day off)`
                            : date
                      }
                      className={`h-9 rounded-lg text-xs font-semibold tabular-nums border transition-colors ${
                        isSelected
                          ? 'bg-[#0B1B3B] border-[#0B1B3B] text-white'
                          : existing
                            ? 'bg-pink-50 border-pink-300 text-pink-900'
                            : isSunday
                              ? 'bg-slate-100 border-slate-200 text-slate-400'
                              : date === today
                              ? 'border-blue-400 text-blue-800 hover:bg-blue-50'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                <span className="inline-block w-2.5 h-2.5 rounded-sm bg-pink-300 align-middle mr-1" />
                Already declared
                <span className="inline-block w-2.5 h-2.5 rounded-sm bg-slate-300 align-middle ml-3 mr-1" />
                Sunday · fixed weekly off for everyone
              </p>
            </div>

            {/* Reason + festival */}
            <div className="space-y-3">
              <div>
                <label htmlFor="holiday-reason" className="block text-xs font-medium text-slate-700 mb-1">
                  Reason for the holiday
                </label>
                <input
                  id="holiday-reason"
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={isFestival ? 'Festival name, e.g. Diwali' : 'e.g. Office maintenance'}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={isFestival}
                  onChange={(e) => setIsFestival(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-pink-600"
                />
                <span className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1">
                    <PartyPopper className="w-3.5 h-3.5 text-pink-600" /> This is a festival
                  </span>
                  <span className="block text-slate-500 mt-0.5">
                    Employees will see a &ldquo;Happy {reason.trim() || 'festival'}!&rdquo; greeting on that day.
                  </span>
                </span>
              </label>

              <div className="text-xs text-slate-600">
                <p className="font-medium text-slate-700 mb-1">Selected dates ({selectedDates.length})</p>
                {selectedDates.length === 0 ? (
                  <p className="text-slate-400">No dates selected yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDate(d)}
                        aria-label={`Remove ${d}`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 font-mono text-[11px] text-slate-700 hover:bg-slate-200"
                      >
                        {d}
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {feedback && (
                <p className={`text-xs font-medium ${feedback.tone === 'ok' ? 'text-emerald-700' : 'text-red-700'}`}>
                  {feedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="h-10 px-4 rounded-lg bg-[#0B1B3B] hover:bg-[#132B5C] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CalendarPlus className="w-4 h-4" />
                <span>{saving ? 'Saving…' : 'Fix Holidays'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {holidays.length === 0 ? (
          <p className="p-10 text-center text-xs text-slate-500">No holidays added yet.</p>
        ) : (
          holidays.map((h) => (
            <div key={h.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#0B1B3B] inline-flex items-center gap-1.5">
                  {h.category === 'Festival Holidays' && <PartyPopper className="w-3.5 h-3.5 text-pink-600" />}
                  {h.name}
                </p>
                <p className="text-xs text-slate-500">
                  <span className="font-mono tabular-nums">{h.holidayDate}</span> ·{' '}
                  {h.category === 'Festival Holidays' ? 'Festival' : h.category} · {h.scope}
                </p>
                {h.description && <p className="text-xs text-slate-600 mt-0.5">{h.description}</p>}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => handleDelete(h.id)}
                  aria-label={`Delete holiday ${h.name} on ${h.holidayDate}`}
                  className="p-2 text-slate-400 hover:text-red-600 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
