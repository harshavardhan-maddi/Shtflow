import { useState } from 'react';
import { Plus, Shield, Users, Trash2 } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { Employee, RoleItem, TeamItem } from '../../types/workspace';

const ALL_PERMISSIONS = [
  'manage_admins',
  'manage_employees',
  'manage_roles',
  'manage_teams',
  'assign_tasks',
  'monitor_all_attendance',
  'approve_leaves',
  'approve_permissions',
  'manage_holidays',
  'configure_work_hours',
  'view_all_reports',
  'manage_settings',
  'view_audit_logs',
  'view_team_members',
  'view_team_attendance',
  'assign_team_tasks',
  'create_subtasks',
  'review_daily_reports',
  'recommend_team_leaves',
  'approve_task_completion',
];

export function AdminRolesView({
  roles,
  isSuperAdmin,
  onRefresh,
}: {
  roles: RoleItem[];
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [savingId, setSavingId] = useState<number | null>(null);
  const [message, setMessage] = useState('');

  const handleTogglePerm = async (role: RoleItem, perm: string) => {
    if (!isSuperAdmin || role.slug === 'super_admin') return;
    setSavingId(role.id);
    setMessage('');
    const next = role.permissions.includes(perm)
      ? role.permissions.filter((p) => p !== perm)
      : [...role.permissions, perm];
    try {
      await apiRequest(`/api/roles/${role.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ permissions: next }),
      });
      setMessage(`Updated permissions for ${role.name}.`);
      await onRefresh();
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {message && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900">
          {message}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {roles.map((role) => (
          <section key={role.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-base text-[#0B1B3B] flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-700" />
                  <span>{role.name}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">{role.description}</p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {role.permissions.length} perms
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
              {ALL_PERMISSIONS.map((perm) => {
                const checked = role.permissions.includes(perm);
                const disabled = !isSuperAdmin || role.slug === 'super_admin' || savingId === role.id;
                return (
                  <label
                    key={perm}
                    className={`flex items-center gap-2 text-xs py-1 ${
                      disabled ? 'text-slate-500' : 'text-slate-800 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => handleTogglePerm(role, perm)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                    />
                    <span className="truncate">{perm.replace(/_/g, ' ')}</span>
                  </label>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

export function AdminTeamsView({
  teams,
  employees,
  canManage,
  onRefresh,
}: {
  teams: TeamItem[];
  employees: Employee[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Engineering');
  const [description, setDescription] = useState('');
  const [leaderCode, setLeaderCode] = useState('');
  const [memberPick, setMemberPick] = useState<Record<number, string>>({});
  const [notice, setNotice] = useState('');

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice('');
    try {
      await apiRequest('/api/teams', {
        method: 'POST',
        body: JSON.stringify({
          name,
          department,
          description,
          teamLeaderEmployeeCode: leaderCode || null,
        }),
      });
      setName('');
      setDescription('');
      setNotice('Team created successfully.');
      await onRefresh();
    } catch (err: unknown) {
      setNotice(err instanceof Error ? err.message : 'Unable to create team.');
    }
  };

  const handleAddMember = async (teamId: number) => {
    const empId = Number(memberPick[teamId]);
    if (!empId) return;
    await apiRequest(`/api/teams/${teamId}/members`, {
      method: 'POST',
      body: JSON.stringify({ employeeId: empId, roleInTeam: 'Member' }),
    });
    setMemberPick({ ...memberPick, [teamId]: '' });
    await onRefresh();
  };

  const handleRemoveMember = async (teamId: number, empId: number) => {
    await apiRequest(`/api/teams/${teamId}/members/${empId}`, { method: 'DELETE' });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900">
          {notice}
        </div>
      )}

      {canManage && (
        <form onSubmit={handleCreateTeam} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-display font-semibold text-base text-[#0B1B3B]">Create New Team</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Team name"
              className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="text"
              required
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Department"
              className="h-10 px-3 rounded-lg border border-slate-300 text-sm"
            />
            <select
              value={leaderCode}
              onChange={(e) => setLeaderCode(e.target.value)}
              aria-label="Select Team Leader"
              className="h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">Assign Team Leader</option>
              {employees.map((e) => (
                <option key={e.id} value={e.employeeId}>
                  {e.fullName} ({e.employeeId})
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Create Team</span>
            </button>
          </div>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Team scope and deliverables description..."
            className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
          />
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {teams.map((team) => (
          <section key={team.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display font-semibold text-base text-[#0B1B3B] flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-700" />
                  <span>{team.name}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {team.department} · Leader: {team.leader ? `${team.leader.fullName} (${team.leader.employeeId})` : 'Unassigned'}
                </p>
              </div>
              <span className="text-xs font-mono text-slate-600 tabular-nums">{team.memberCount} members</span>
            </div>

            {team.description && <p className="text-xs text-slate-600">{team.description}</p>}

            <div className="divide-y divide-slate-100">
              {team.members.map((m) => (
                <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{m.employee.fullName}</span>
                    <span className="text-slate-500"> · {m.employee.employeeId} · {m.roleInTeam}</span>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(team.id, m.employeeId)}
                      aria-label={`Remove ${m.employee.fullName} from ${team.name}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {canManage && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <select
                  value={memberPick[team.id] ?? ''}
                  onChange={(e) => setMemberPick({ ...memberPick, [team.id]: e.target.value })}
                  aria-label={`Add member to ${team.name}`}
                  className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">Add employee to team...</option>
                  {employees.map((e) => (
                    <option key={e.id} value={String(e.id)}>
                      {e.fullName} ({e.employeeId})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => handleAddMember(team.id)}
                  className="h-9 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
                >
                  Add
                </button>
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
