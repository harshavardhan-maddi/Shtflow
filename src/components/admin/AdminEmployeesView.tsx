import { useState } from 'react';
import {
  Download,
  History,
  KeyRound,
  Plus,
  Power,
  RotateCcw,
  Search,
  Upload,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { apiRequest, downloadReportFile } from '../../lib/api';
import type { Employee, RoleItem, TeamItem } from '../../types/workspace';
import { getIstDateString } from '../../utils/workforce';
import { TableSkeleton } from '../ui/Skeleton';

interface LifecycleEvent {
  type: 'shutdown' | 'retrieved';
  date: string;
  reason: string;
  retrievalMode?: 'past_role' | 'new_role';
  roleSlug?: string;
  designation?: string;
  department?: string;
  actorName?: string;
  recordedAt?: string;
}

interface AdminEmployeesViewProps {
  employees: Employee[];
  teams: TeamItem[];
  roles: RoleItem[];
  loading: boolean;
  canManage: boolean;
  currentEmployeeId?: number;
  onRefresh: () => Promise<void>;
}

function formatRoleLabel(roleSlug: string): string {
  if (roleSlug === 'super_admin') return 'Super Admin';
  if (roleSlug === 'admin_hr') return 'Admin / HR';
  if (roleSlug === 'team_leader') return 'Team Leader';
  return 'Staff';
}

function parseLifecycleHistory(json?: string | null): LifecycleEvent[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as LifecycleEvent[]) : [];
  } catch {
    return [];
  }
}

export function AdminEmployeesView({
  employees,
  teams,
  roles,
  loading,
  canManage,
  currentEmployeeId,
  onRefresh,
}: AdminEmployeesViewProps) {
  const [directoryTab, setDirectoryTab] = useState<'current' | 'past'>('current');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [showBulkForm, setShowBulkForm] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Staff Shutdown selection & form state
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showShutdownForm, setShowShutdownForm] = useState(false);
  const [shutdownDate, setShutdownDate] = useState(getIstDateString());
  const [shutdownReason, setShutdownReason] = useState('');

  // Retrieve Past Member form state
  const [retrieveTarget, setRetrieveTarget] = useState<Employee | null>(null);
  const [retrieveForm, setRetrieveForm] = useState({
    retrievalMode: 'past_role' as 'past_role' | 'new_role',
    retrievedDate: getIstDateString(),
    retrievedReason: '',
    fullName: '',
    email: '',
    mobile: '',
    roleSlug: 'staff',
    designation: '',
    department: '',
    teamId: '',
    employmentType: 'Full-Time',
    shiftStartTime: '09:30',
    shiftEndTime: '18:30',
    dailyWorkingHours: 8,
  });

  // Add employee form state
  const [form, setForm] = useState({
    fullName: '',
    employeeId: '',
    email: '',
    mobile: '',
    designation: '',
    department: 'Engineering',
    roleSlug: 'staff',
    teamId: '',
    teamLeaderId: '',
    dateOfJoining: getIstDateString(),
    employmentType: 'Full-Time',
    dailyWorkingHours: 8,
    weeklyWorkingDays: 5,
    shiftStartTime: '09:30',
    shiftEndTime: '18:30',
    breakDurationMinutes: 60,
    status: 'Active',
  });

  const [csvText, setCsvText] = useState(
    'fullName,employeeId,email,mobile,designation,department,role\nNikhil Sharma,SHT-1020,nikhil.s@sakithharvan.in,9848011020,Backend Developer,Engineering,staff',
  );

  const currentMembers = employees.filter((e) => e.status !== 'Shutdown');
  const pastMembers = employees.filter((e) => e.status === 'Shutdown');
  const activePool = directoryTab === 'current' ? currentMembers : pastMembers;

  const departments = Array.from(new Set(employees.map((e) => e.department))).sort();
  const teamLeaders = currentMembers.filter(
    (e) => e.roleSlug === 'team_leader' || e.roleSlug === 'super_admin' || e.roleSlug === 'admin_hr',
  );

  const filtered = activePool.filter((e) => {
    if (deptFilter && e.department !== deptFilter) return false;
    if (roleFilter && e.roleSlug !== roleFilter) return false;
    if (teamFilter && String(e.teamId ?? '') !== teamFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.employeeId.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const selectableVisible = filtered.filter((e) => e.id !== currentEmployeeId);
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((e) => selectedIds.includes(e.id));

  const selectedEmp = selectedEmpId !== null ? employees.find((e) => e.id === selectedEmpId) ?? null : null;
  const selectedForShutdown = currentMembers.filter((e) => selectedIds.includes(e.id));

  const toggleSelectOne = (empId: number) => {
    setSelectedIds((prev) => (prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]));
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(selectableVisible.map((e) => e.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const next = new Set(selectedIds);
      selectableVisible.forEach((e) => next.add(e.id));
      setSelectedIds(Array.from(next));
    }
  };

  const openShutdownForEmployees = (ids: number[]) => {
    setSelectedIds(ids);
    setShutdownDate(getIstDateString());
    setShutdownReason('');
    setShowShutdownForm(true);
    setShowAddForm(false);
    setShowBulkForm(false);
    setRetrieveTarget(null);
    setFeedback(null);
  };

  const openRetrieveForm = (emp: Employee) => {
    const pastRole = emp.previousRoleSlug || emp.roleSlug;
    const pastDesignation = emp.previousDesignation || emp.designation;
    setRetrieveTarget(emp);
    setRetrieveForm({
      retrievalMode: 'past_role',
      retrievedDate: getIstDateString(),
      retrievedReason: '',
      fullName: emp.fullName,
      email: emp.email,
      mobile: '',
      roleSlug: pastRole,
      designation: pastDesignation,
      department: emp.department,
      teamId: emp.teamId ? String(emp.teamId) : '',
      employmentType: emp.employmentType || 'Full-Time',
      shiftStartTime: emp.shiftStartTime || '09:30',
      shiftEndTime: emp.shiftEndTime || '18:30',
      dailyWorkingHours: emp.dailyWorkingHours || 8,
    });
    setShowAddForm(false);
    setShowBulkForm(false);
    setShowShutdownForm(false);
    setFeedback(null);
  };

  const handleRetrievalModeChange = (mode: 'past_role' | 'new_role') => {
    if (!retrieveTarget) return;
    if (mode === 'past_role') {
      setRetrieveForm((prev) => ({
        ...prev,
        retrievalMode: 'past_role',
        roleSlug: retrieveTarget.previousRoleSlug || retrieveTarget.roleSlug,
        designation: retrieveTarget.previousDesignation || retrieveTarget.designation,
        department: retrieveTarget.department,
        teamId: retrieveTarget.teamId ? String(retrieveTarget.teamId) : '',
        employmentType: retrieveTarget.employmentType || 'Full-Time',
        shiftStartTime: retrieveTarget.shiftStartTime || '09:30',
        shiftEndTime: retrieveTarget.shiftEndTime || '18:30',
        dailyWorkingHours: retrieveTarget.dailyWorkingHours || 8,
      }));
    } else {
      setRetrieveForm((prev) => ({
        ...prev,
        retrievalMode: 'new_role',
      }));
    }
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/employees', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          teamId: form.teamId ? Number(form.teamId) : null,
          teamLeaderId: form.teamLeaderId ? Number(form.teamLeaderId) : null,
        }),
      });
      setFeedback({ type: 'ok', text: `Employee ${form.employeeId.toUpperCase()} registered successfully.` });
      setShowAddForm(false);
      setForm({
        ...form,
        fullName: '',
        employeeId: '',
        email: '',
        mobile: '',
        designation: '',
      });
      await onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add employee.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ importedCount: number; errors: string[] }>('/api/employees/bulk-import', {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      setFeedback({
        type: 'ok',
        text: `Imported ${res.importedCount} employee(s).${res.errors.length ? ` Skipped: ${res.errors.join(' ')}` : ''}`,
      });
      setShowBulkForm(false);
      await onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Bulk import failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmShutdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ shutdownCount: number }>('/api/employees/shutdown', {
        method: 'POST',
        body: JSON.stringify({
          employeeIds: selectedIds,
          shutdownDate,
          reason: shutdownReason.trim(),
        }),
      });
      await onRefresh();
      setSelectedIds([]);
      setShowShutdownForm(false);
      setShutdownReason('');
      setFeedback({
        type: 'ok',
        text: `${res.shutdownCount} staff member(s) marked as Staff Shutdown and moved to Past Members.`,
      });
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Staff shutdown failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitRetrieve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retrieveTarget) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiRequest(`/api/employees/${retrieveTarget.id}/retrieve`, {
        method: 'POST',
        body: JSON.stringify({
          retrievalMode: retrieveForm.retrievalMode,
          retrievedDate: retrieveForm.retrievedDate,
          retrievedReason: retrieveForm.retrievedReason.trim(),
          fullName: retrieveForm.fullName.trim(),
          email: retrieveForm.email.trim(),
          mobile: retrieveForm.mobile.trim() || undefined,
          roleSlug: retrieveForm.roleSlug,
          designation: retrieveForm.designation.trim(),
          department: retrieveForm.department.trim(),
          teamId: retrieveForm.teamId ? Number(retrieveForm.teamId) : null,
          employmentType: retrieveForm.employmentType,
          shiftStartTime: retrieveForm.shiftStartTime,
          shiftEndTime: retrieveForm.shiftEndTime,
          dailyWorkingHours: Number(retrieveForm.dailyWorkingHours),
        }),
      });
      const retrievedLabel = `${retrieveTarget.fullName} (${retrieveTarget.employeeId})`;
      const nextDesignation = retrieveForm.designation.trim();
      await onRefresh();
      setRetrieveTarget(null);
      setDirectoryTab('current');
      setFeedback({
        type: 'ok',
        text: `${retrievedLabel} retrieved to Current Members as ${nextDesignation}.`,
      });
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to retrieve past member.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (emp: Employee) => {
    setFeedback(null);
    const nextStatus = emp.status === 'Inactive' ? 'Active' : 'Inactive';
    try {
      await apiRequest(`/api/employees/${emp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({ type: 'ok', text: `${emp.fullName} marked as ${nextStatus}.` });
      await onRefresh();
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    }
  };

  const handleResetAccess = async (emp: Employee) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/employees/${emp.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ resetLoginAccess: true }),
      });
      setFeedback({ type: 'ok', text: `Revoked active login sessions for ${emp.employeeId}.` });
    } catch (err: unknown) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to reset login access.' });
    }
  };

  const lifecycleEvents = parseLifecycleHistory(selectedEmp?.lifecycleHistoryJson);

  return (
    <div className="space-y-5">
      {/* Current Members vs Past Members Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Member directory tabs"
          className="inline-flex rounded-xl bg-white border border-slate-200 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={directoryTab === 'current'}
            onClick={() => {
              setDirectoryTab('current');
              setRetrieveTarget(null);
            }}
            className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              directoryTab === 'current'
                ? 'bg-[#0B1B3B] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Current Members</span>
            <span className="font-mono tabular-nums opacity-80">({currentMembers.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={directoryTab === 'past'}
            onClick={() => {
              setDirectoryTab('past');
              setShowShutdownForm(false);
              setSelectedIds([]);
            }}
            className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
              directoryTab === 'past'
                ? 'bg-[#0B1B3B] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Past Members</span>
            <span className="font-mono tabular-nums opacity-80">({pastMembers.length})</span>
          </button>
        </div>

        {directoryTab === 'current' && canManage && (
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => openShutdownForEmployees(selectedIds)}
            className={`h-10 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
              selectedIds.length > 0
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>
              Mark Staff Shutdown{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
            </span>
          </button>
        )}
      </div>

      {/* Action & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                directoryTab === 'current' ? 'Search current members...' : 'Search past members...'
              }
              aria-label="Search employees"
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/25"
            />
          </div>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="Filter by department"
            className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white max-w-[140px]"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label="Filter by team"
            className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white max-w-[140px]"
          >
            <option value="">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}</option>
            ))}
          </select>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 bg-white max-w-[125px]"
          >
            <option value="">All Roles</option>
            {roles.map((r) => (
              <option key={r.slug} value={r.slug}>{r.name}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadReportFile('employees', 'csv')}
            className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          {canManage && directoryTab === 'current' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setShowBulkForm((v) => !v);
                  setShowAddForm(false);
                  setShowShutdownForm(false);
                }}
                className="h-10 px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Bulk CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm((v) => !v);
                  setShowBulkForm(false);
                  setShowShutdownForm(false);
                }}
                className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Add Employee</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
          role="status"
        >
          {feedback.text}
        </div>
      )}

      {/* Staff Shutdown Confirmation Form */}
      {showShutdownForm && canManage && selectedForShutdown.length > 0 && (
        <form
          onSubmit={handleConfirmShutdown}
          className="bg-white border border-red-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-red-100 pb-3">
            <div>
              <h3 className="font-display font-semibold text-base text-red-800">
                Confirm Staff Shutdown ({selectedForShutdown.length})
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                Selected staff move to Past Members. Their records remain archived, active sessions end immediately, and login displays &ldquo;Your role has been completed in the organization.&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowShutdownForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
              Selected Staff Members
            </p>
            <ul className="divide-y divide-slate-200 text-xs">
              {selectedForShutdown.map((emp) => (
                <li key={emp.id} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {emp.fullName}{' '}
                    <span className="font-mono text-slate-500 font-normal">({emp.employeeId})</span>
                  </span>
                  <span className="text-slate-600">
                    {emp.designation} · {emp.department}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="shutdown-date" className="block text-xs font-medium text-slate-700 mb-1">
                Shutdown Date *
              </label>
              <input
                id="shutdown-date"
                type="date"
                required
                value={shutdownDate}
                onChange={(e) => setShutdownDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="shutdown-reason" className="block text-xs font-medium text-slate-700 mb-1">
                Shutdown Reason *
              </label>
              <input
                id="shutdown-reason"
                type="text"
                required
                value={shutdownReason}
                onChange={(e) => setShutdownReason(e.target.value)}
                placeholder="e.g. Role completed, Contract concluded, Resigned"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowShutdownForm(false)}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              <Power className="w-3.5 h-3.5" />
              <span>{submitting ? 'Moving to Past Members...' : 'Submit Staff Shutdown'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Retrieve Past Member Form */}
      {retrieveTarget && canManage && (
        <form
          onSubmit={handleSubmitRetrieve}
          className="bg-white border border-blue-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
                Retrieve Past Member to Current Members
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {retrieveTarget.fullName} (<span className="font-mono">{retrieveTarget.employeeId}</span>) · Past Role:{' '}
                <span className="font-medium text-slate-700">
                  {formatRoleLabel(retrieveTarget.previousRoleSlug || retrieveTarget.roleSlug)} (
                  {retrieveTarget.previousDesignation || retrieveTarget.designation})
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRetrieveTarget(null)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          {/* Retrieval Mode Selection */}
          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">Select Role & Details Option *</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  retrieveForm.retrievalMode === 'past_role'
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="retrievalMode"
                  value="past_role"
                  checked={retrieveForm.retrievalMode === 'past_role'}
                  onChange={() => handleRetrievalModeChange('past_role')}
                  className="mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#0B1B3B]">Restore Past Role & Details</p>
                  <p className="text-slate-600 mt-0.5">
                    Return with previous role ({formatRoleLabel(retrieveTarget.previousRoleSlug || retrieveTarget.roleSlug)}) and designation ({retrieveTarget.previousDesignation || retrieveTarget.designation}).
                  </p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                  retrieveForm.retrievalMode === 'new_role'
                    ? 'border-blue-600 bg-blue-50/50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="retrievalMode"
                  value="new_role"
                  checked={retrieveForm.retrievalMode === 'new_role'}
                  onChange={() => handleRetrievalModeChange('new_role')}
                  className="mt-0.5"
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#0B1B3B]">Assign New Role & Details</p>
                  <p className="text-slate-600 mt-0.5">
                    Re-onboard with a new role, designation, department, team, shift, or updated phone number.
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="retrieve-date" className="block text-xs font-medium text-slate-700 mb-1">
                Retrieved Date *
              </label>
              <input
                id="retrieve-date"
                type="date"
                required
                value={retrieveForm.retrievedDate}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, retrievedDate: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="retrieve-reason" className="block text-xs font-medium text-slate-700 mb-1">
                Reason for Retrieval *
              </label>
              <input
                id="retrieve-reason"
                type="text"
                required
                value={retrieveForm.retrievedReason}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, retrievedReason: e.target.value })}
                placeholder="e.g. Rejoined for new project phase, Contract renewed"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="retrieve-role" className="block text-xs font-medium text-slate-700 mb-1">
                Role {retrieveForm.retrievalMode === 'past_role' ? '(Past)' : '(New) *'}
              </label>
              <select
                id="retrieve-role"
                value={retrieveForm.roleSlug}
                disabled={retrieveForm.retrievalMode === 'past_role'}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, roleSlug: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white disabled:bg-slate-100 disabled:text-slate-600"
              >
                {roles.map((r) => (
                  <option key={r.slug} value={r.slug}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="retrieve-designation" className="block text-xs font-medium text-slate-700 mb-1">
                Designation *
              </label>
              <input
                id="retrieve-designation"
                type="text"
                required
                value={retrieveForm.designation}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, designation: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label htmlFor="retrieve-department" className="block text-xs font-medium text-slate-700 mb-1">
                Department *
              </label>
              <input
                id="retrieve-department"
                type="text"
                required
                value={retrieveForm.department}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, department: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>

            <div>
              <label htmlFor="retrieve-team" className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Team
              </label>
              <select
                id="retrieve-team"
                value={retrieveForm.teamId}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, teamId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Unassigned</option>
                {teams.map((t) => (
                  <option key={t.id} value={String(t.id)}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="retrieve-employment-type" className="block text-xs font-medium text-slate-700 mb-1">
                Employment Type
              </label>
              <select
                id="retrieve-employment-type"
                value={retrieveForm.employmentType}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, employmentType: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="Full-Time">Full-Time</option>
                <option value="Contract">Contract</option>
                <option value="Part-Time">Part-Time</option>
                <option value="Intern">Intern</option>
              </select>
            </div>
            <div>
              <label htmlFor="retrieve-mobile" className="block text-xs font-medium text-slate-700 mb-1">
                Update Phone / Password (Optional)
              </label>
              <input
                id="retrieve-mobile"
                type="tel"
                value={retrieveForm.mobile}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, mobile: e.target.value })}
                placeholder={`Keep existing (${retrieveTarget.mobileMasked})`}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="retrieve-email" className="block text-xs font-medium text-slate-700 mb-1">
                Official Email *
              </label>
              <input
                id="retrieve-email"
                type="email"
                required
                value={retrieveForm.email}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, email: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shift Start / End (IST)</label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  aria-label="Shift start time"
                  value={retrieveForm.shiftStartTime}
                  onChange={(e) => setRetrieveForm({ ...retrieveForm, shiftStartTime: e.target.value })}
                  className="flex-1 h-10 px-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
                <input
                  type="time"
                  aria-label="Shift end time"
                  value={retrieveForm.shiftEndTime}
                  onChange={(e) => setRetrieveForm({ ...retrieveForm, shiftEndTime: e.target.value })}
                  className="flex-1 h-10 px-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label htmlFor="retrieve-hours" className="block text-xs font-medium text-slate-700 mb-1">
                Daily Working Hours
              </label>
              <input
                id="retrieve-hours"
                type="number"
                min={4}
                max={14}
                value={retrieveForm.dailyWorkingHours}
                onChange={(e) => setRetrieveForm({ ...retrieveForm, dailyWorkingHours: Number(e.target.value) })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRetrieveTarget(null)}
              className="h-10 px-4 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-60 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{submitting ? 'Retrieving Member...' : 'Retrieve to Current Members'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Add New Employee Form */}
      {showAddForm && canManage && (
        <form onSubmit={handleCreateEmployee} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="font-display font-semibold text-base text-[#0B1B3B]">Register New Employee</h3>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g. Arjun Reddy"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unique Employee ID *</label>
              <input
                type="text"
                required
                value={form.employeeId}
                onChange={(e) => setForm({ ...form, employeeId: e.target.value.toUpperCase() })}
                placeholder="e.g. SHT-1015"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Official Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@sakithharvan.in"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number (Login Password) *</label>
              <input
                type="tel"
                required
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                placeholder="9848011015"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Designation *</label>
              <input
                type="text"
                required
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
                placeholder="Software Engineer"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Department *</label>
              <input
                type="text"
                required
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Employee Role</label>
              <select
                value={form.roleSlug}
                onChange={(e) => setForm({ ...form, roleSlug: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                {roles.map((r) => (
                  <option key={r.slug} value={r.slug}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Team</label>
              <select
                value={form.teamId}
                onChange={(e) => setForm({ ...form, teamId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Select Team</option>
                {teams.map((t) => (
                  <option key={t.id} value={String(t.id)}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Team Leader</label>
              <select
                value={form.teamLeaderId}
                onChange={(e) => setForm({ ...form, teamLeaderId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Select Leader</option>
                {teamLeaders.map((l) => (
                  <option key={l.id} value={String(l.id)}>{l.fullName} ({l.employeeId})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shift Start / End (IST)</label>
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={form.shiftStartTime}
                  onChange={(e) => setForm({ ...form, shiftStartTime: e.target.value })}
                  className="flex-1 h-10 px-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
                <input
                  type="time"
                  value={form.shiftEndTime}
                  onChange={(e) => setForm({ ...form, shiftEndTime: e.target.value })}
                  className="flex-1 h-10 px-2.5 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Daily Hours / Break (min)</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={4}
                  max={14}
                  value={form.dailyWorkingHours}
                  onChange={(e) => setForm({ ...form, dailyWorkingHours: Number(e.target.value) })}
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={form.breakDurationMinutes}
                  onChange={(e) => setForm({ ...form, breakDurationMinutes: Number(e.target.value) })}
                  className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Joining</label>
              <input
                type="date"
                value={form.dateOfJoining}
                onChange={(e) => setForm({ ...form, dateOfJoining: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? 'Saving Employee...' : 'Create Employee Record'}
            </button>
          </div>
        </form>
      )}

      {/* Bulk CSV Import Panel */}
      {showBulkForm && canManage && (
        <form onSubmit={handleBulkImport} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-semibold text-base text-[#0B1B3B]">Bulk Employee CSV Import</h3>
            <button type="button" onClick={() => setShowBulkForm(false)} className="text-xs text-slate-500">
              Close
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Paste comma-separated records with headers: <code className="font-mono">fullName,employeeId,email,mobile,designation,department,role</code>
          </p>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full p-3 rounded-lg border border-slate-300 text-xs font-mono"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
            >
              {submitting ? 'Importing...' : 'Run Bulk Import'}
            </button>
          </div>
        </form>
      )}

      {/* Employee Directory Table */}
      {loading ? (
        <TableSkeleton />
      ) : directoryTab === 'current' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  {canManage && (
                    <th className="py-3 pl-4 pr-2 w-10">
                      <input
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all current members"
                        className="rounded border-slate-300"
                      />
                    </th>
                  )}
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">ID & Contact</th>
                  <th className="py-3 px-4">Department & Team</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Shift (IST)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((emp) => {
                  const isSelf = emp.id === currentEmployeeId;
                  const isChecked = selectedIds.includes(emp.id);
                  return (
                    <tr
                      key={emp.id}
                      className={`hover:bg-slate-50/70 ${isChecked ? 'bg-red-50/35' : ''}`}
                    >
                      {canManage && (
                        <td className="py-3 pl-4 pr-2">
                          <input
                            type="checkbox"
                            disabled={isSelf}
                            checked={isChecked}
                            onChange={() => toggleSelectOne(emp.id)}
                            aria-label={`Select ${emp.fullName} for staff shutdown`}
                            className="rounded border-slate-300 disabled:opacity-40"
                          />
                        </td>
                      )}
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedEmpId(emp.id)}
                          className="text-left hover:text-blue-700"
                        >
                          <p className="font-semibold text-slate-900">{emp.fullName}</p>
                          <p className="text-xs text-slate-500">{emp.designation}</p>
                        </button>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                        <p className="font-semibold text-[#0B1B3B]">{emp.employeeId}</p>
                        <p className="text-slate-500">{emp.mobileMasked}</p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="font-medium text-slate-800">{emp.department}</p>
                        <p className="text-slate-500">{emp.teamName || 'Unassigned'}</p>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-slate-700">
                        {formatRoleLabel(emp.roleSlug)}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-600 tabular-nums">
                        {emp.shiftStartTime} – {emp.shiftEndTime}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            emp.status === 'Active'
                              ? 'text-emerald-700'
                              : emp.status === 'On Leave'
                                ? 'text-blue-700'
                                : 'text-red-700'
                          }
                        >
                          {emp.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canManage && (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleResetAccess(emp)}
                              title={`Reset login sessions for ${emp.fullName}`}
                              aria-label={`Reset login access for ${emp.fullName}`}
                              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(emp)}
                              title={emp.status === 'Inactive' ? `Reactivate ${emp.fullName}` : `Deactivate ${emp.fullName}`}
                              aria-label={emp.status === 'Inactive' ? `Reactivate ${emp.fullName}` : `Deactivate ${emp.fullName}`}
                              className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                            >
                              {emp.status === 'Inactive' ? (
                                <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <UserX className="w-3.5 h-3.5 text-amber-600" />
                              )}
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                onClick={() => openShutdownForEmployees([emp.id])}
                                title={`Mark ${emp.fullName} as Staff Shutdown`}
                                aria-label={`Mark ${emp.fullName} as Staff Shutdown`}
                                className="p-2 rounded-lg border border-red-200 hover:bg-red-50 text-red-600"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={canManage ? 8 : 7} className="py-10 text-center text-xs text-slate-500">
                      {currentMembers.length === 0
                        ? 'No candidates or staff members added yet. Click "Add Employee" to onboard your first member.'
                        : 'No current members match the active filters.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Past Members Table */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Past Member</th>
                  <th className="py-3 px-4">ID & Contact</th>
                  <th className="py-3 px-4">Past Department & Role</th>
                  <th className="py-3 px-4">Shutdown Date & Reason</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedEmpId(emp.id)}
                        className="text-left hover:text-blue-700"
                      >
                        <p className="font-semibold text-slate-900">{emp.fullName}</p>
                        <p className="text-xs text-slate-500">{emp.previousDesignation || emp.designation}</p>
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      <p className="font-semibold text-[#0B1B3B]">{emp.employeeId}</p>
                      <p className="text-slate-500">{emp.mobileMasked}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-medium text-slate-800">{emp.department}</p>
                      <p className="text-slate-500">
                        {formatRoleLabel(emp.previousRoleSlug || emp.roleSlug)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-mono font-semibold text-slate-800 tabular-nums">
                        {emp.shutdownDate || '—'}
                      </p>
                      <p className="text-slate-500 max-w-xs truncate">
                        {emp.shutdownReason || 'Role completed in organization'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEmpId(emp.id)}
                          className="h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
                        >
                          View Records
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openRetrieveForm(emp)}
                            aria-label={`Retrieve ${emp.fullName}`}
                            className="h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retrieve</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-xs text-slate-500">
                      No past members yet. Staff marked as Staff Shutdown move here so their historical records remain viewable.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Selected Employee Profile & Records Inspector */}
      {selectedEmp && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
                {selectedEmp.fullName} · <span className="font-mono">{selectedEmp.employeeId}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {selectedEmp.designation} · {selectedEmp.department} · Joined {selectedEmp.dateOfJoining} · Status:{' '}
                <span className={selectedEmp.status === 'Shutdown' ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                  {selectedEmp.status === 'Shutdown' ? 'Past Member (Staff Shutdown)' : selectedEmp.status}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-3">
              {selectedEmp.status === 'Shutdown' && canManage && (
                <button
                  type="button"
                  onClick={() => openRetrieveForm(selectedEmp)}
                  className="h-9 px-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retrieve Member</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEmpId(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Close Profile
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <div>
              <p className="text-slate-500">Official Email</p>
              <p className="font-medium text-slate-900 mt-0.5">{selectedEmp.email}</p>
            </div>
            <div>
              <p className="text-slate-500">Registered Phone</p>
              <p className="font-mono font-medium text-slate-900 mt-0.5">{selectedEmp.mobileMasked}</p>
            </div>
            <div>
              <p className="text-slate-500">Working Schedule</p>
              <p className="font-mono font-medium text-slate-900 mt-0.5">
                {selectedEmp.dailyWorkingHours}h/day · {selectedEmp.weeklyWorkingDays}d/wk · {selectedEmp.breakDurationMinutes}m break
              </p>
            </div>
            <div>
              <p className="text-slate-500">Policy Consent</p>
              <p className="font-medium text-slate-900 mt-0.5">
                {selectedEmp.consentAccepted ? `Accepted (v${selectedEmp.consentVersion || '2026.1'})` : 'Pending First-Time Acceptance'}
              </p>
            </div>
          </div>

          {(selectedEmp.shutdownDate || selectedEmp.retrievedDate || lifecycleEvents.length > 0) && (
            <div className="border-t border-slate-100 pt-3 space-y-2.5">
              <h4 className="text-xs font-semibold text-[#0B1B3B]">Staff Shutdown & Retrieval History</h4>
              {lifecycleEvents.length > 0 ? (
                <ul className="divide-y divide-slate-100 text-xs">
                  {lifecycleEvents.map((ev, idx) => (
                    <li key={`${ev.type}-${ev.recordedAt || idx}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span
                          className={`font-semibold ${
                            ev.type === 'shutdown' ? 'text-red-700' : 'text-blue-700'
                          }`}
                        >
                          {ev.type === 'shutdown'
                            ? 'Marked Staff Shutdown'
                            : ev.retrievalMode === 'new_role'
                              ? 'Retrieved (New Role)'
                              : 'Retrieved (Past Role)'}
                        </span>
                        <span className="text-slate-600">
                          {' '}· {ev.designation || '—'} ({formatRoleLabel(ev.roleSlug || 'staff')})
                        </span>
                        <p className="text-slate-500 mt-0.5">
                          Reason: {ev.reason}
                          {ev.actorName ? ` · Recorded by ${ev.actorName}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-slate-600 tabular-nums">{ev.date}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-500">
                  {selectedEmp.shutdownDate
                    ? `Shutdown on ${selectedEmp.shutdownDate}: ${selectedEmp.shutdownReason || 'Role completed'}`
                    : `Retrieved on ${selectedEmp.retrievedDate}: ${selectedEmp.retrievedReason || 'Restored to active workforce'}`}
                </p>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
