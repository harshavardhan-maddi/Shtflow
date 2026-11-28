import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, Plus, RotateCcw } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type { DailyReportItem, Employee, TaskItem, TeamItem } from '../../types/workspace';
import { TableSkeleton } from '../ui/Skeleton';

export function AdminTasksView({
  tasks,
  employees,
  teams,
  loading,
  onRefresh,
}: {
  tasks: TaskItem[];
  employees: Employee[];
  teams: TeamItem[];
  loading: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [feedback, setFeedback] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'Engineering',
    priority: 'High',
    assignedEmployeeId: '',
    assignedTeamId: '',
    dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    estimatedHours: 8,
    instructions: '',
    expectedDeliverables: '',
    requiresReview: true,
  });

  const filtered = statusFilter ? tasks.filter((t) => t.status === statusFilter) : tasks;

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      await apiRequest('/api/tasks', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          assignedEmployeeId: form.assignedEmployeeId ? Number(form.assignedEmployeeId) : null,
          assignedTeamId: form.assignedTeamId ? Number(form.assignedTeamId) : null,
        }),
      });
      setFeedback('Task created and synced in real time to assigned staff.');
      setShowCreate(false);
      setForm({ ...form, title: '', description: '', instructions: '', expectedDeliverables: '' });
      await onRefresh();
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Unable to create task.');
    }
  };

  const handleReviewDecision = async (task: TaskItem, nextStatus: 'Completed' | 'Revision Required') => {
    setFeedback('');
    await apiRequest(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: nextStatus,
        progressPercent: nextStatus === 'Completed' ? 100 : Math.min(task.progressPercent, 80),
        comment:
          nextStatus === 'Completed'
            ? 'Reviewed and approved by management.'
            : 'Revision requested — please address review comments.',
      }),
    });
    setFeedback(`${task.taskCode} updated to ${nextStatus}.`);
    await onRefresh();
  };

  const handleAddSubtask = async (taskId: number) => {
    if (!subtaskTitle.trim()) return;
    await apiRequest(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title: subtaskTitle.trim() }),
    });
    setSubtaskTitle('');
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
          {['', 'Assigned', 'In Progress', 'Submitted for Review', 'Completed', 'Overdue'].map((st) => (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-[#0B1B3B] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st || 'All Tasks'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="h-10 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Assign New Task</span>
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-medium text-blue-900">
          {feedback}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateTask} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h3 className="font-display font-semibold text-base text-[#0B1B3B]">Create & Assign Task</h3>
            <button type="button" onClick={() => setShowCreate(false)} className="text-xs text-slate-500">
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Task Title *</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Deploy Q4 Attendance Audit Export"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assign to Employee</label>
              <select
                value={form.assignedEmployeeId}
                onChange={(e) => setForm({ ...form, assignedEmployeeId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Select Employee</option>
                {employees.map((e) => (
                  <option key={e.id} value={String(e.id)}>
                    {e.fullName} ({e.employeeId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Team</label>
              <select
                value={form.assignedTeamId}
                onChange={(e) => setForm({ ...form, assignedTeamId: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Select Team</option>
                {teams.map((t) => (
                  <option key={t.id} value={String(t.id)}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date *</label>
              <input
                type="date"
                required
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
              <textarea
                rows={2}
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Expected Deliverables</label>
              <input
                type="text"
                value={form.expectedDeliverables}
                onChange={(e) => setForm({ ...form, expectedDeliverables: e.target.value })}
                placeholder="Verified PR, test report, or release notes"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700 pt-5">
              <input
                type="checkbox"
                checked={form.requiresReview}
                onChange={(e) => setForm({ ...form, requiresReview: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>Require Leader/Admin Review before completion</span>
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="h-10 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              Publish Task
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <TableSkeleton />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Task</th>
                  <th className="py-3 px-4">Assignee & Team</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Due</th>
                  <th className="py-3 px-4 text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-xs">
                      <button
                        type="button"
                        onClick={() => setSelectedTask(task)}
                        className="text-left hover:text-blue-700"
                      >
                        <p className="font-semibold text-slate-900 truncate">{task.title}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {task.taskCode} · {task.category}
                        </p>
                      </button>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-medium text-slate-800">{task.assigneeName}</p>
                      <p className="text-slate-500">{task.teamName}</p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          task.priority === 'Critical'
                            ? 'text-red-700'
                            : task.priority === 'High'
                              ? 'text-orange-700'
                              : 'text-slate-700'
                        }
                      >
                        {task.priority}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2 min-w-[110px]">
                        <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-700 rounded-full"
                            style={{ width: `${task.progressPercent}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-600">
                          {task.progressPercent}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold">
                      <span
                        className={
                          task.status === 'Completed'
                            ? 'text-emerald-700'
                            : task.status === 'Overdue'
                              ? 'text-red-700'
                              : task.status === 'Submitted for Review'
                                ? 'text-violet-700'
                                : 'text-blue-700'
                        }
                      >
                        {task.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">{task.dueDate}</td>
                    <td className="py-3 px-4 text-right">
                      {task.status === 'Submitted for Review' && (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleReviewDecision(task, 'Completed')}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewDecision(task, 'Revision Required')}
                            className="px-2.5 py-1.5 rounded-lg border border-orange-300 text-orange-700 hover:bg-orange-50 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Revise</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedTask && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-display font-semibold text-base text-[#0B1B3B]">
                {selectedTask.taskCode} — {selectedTask.title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">{selectedTask.description}</p>
            </div>
            <button type="button" onClick={() => setSelectedTask(null)} className="text-xs text-slate-500">
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Subtasks ({selectedTask.subtasks.length})</p>
              <div className="space-y-1.5">
                {selectedTask.subtasks.map((st) => (
                  <div key={st.id} className="text-xs flex items-center gap-2 text-slate-700">
                    <span className={st.isCompleted ? 'text-emerald-600 font-semibold' : 'text-slate-400'}>
                      {st.isCompleted ? '[Done]' : '[Open]'}
                    </span>
                    <span className={st.isCompleted ? 'line-through text-slate-400' : ''}>{st.title}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-2">
                <input
                  type="text"
                  value={subtaskTitle}
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  placeholder="Add subtask..."
                  className="flex-1 h-9 px-3 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleAddSubtask(selectedTask.id)}
                  className="h-9 px-3 rounded-lg bg-slate-900 text-white text-xs font-medium"
                >
                  Add
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">Activity Timeline</p>
              <div className="space-y-2 max-h-44 overflow-y-auto">
                {selectedTask.updates.length === 0 ? (
                  <p className="text-xs text-slate-500">No progress updates yet.</p>
                ) : (
                  selectedTask.updates.map((u) => (
                    <div key={u.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                      <p className="font-semibold text-slate-800">
                        {u.authorName} · {u.progressPercent}%
                      </p>
                      <p className="text-slate-600 mt-0.5">{u.workCompleted || u.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function AdminDailyReportsView({
  reports,
  missingSubmissions,
  onRefresh,
}: {
  reports: DailyReportItem[];
  missingSubmissions: Employee[];
  onRefresh: () => Promise<void>;
}) {
  const [commentById, setCommentById] = useState<Record<number, string>>({});

  const handleReview = async (id: number, status: 'Reviewed' | 'Correction Requested') => {
    await apiRequest(`/api/daily-reports/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ reviewStatus: status, reviewComment: commentById[id] || '' }),
    });
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      {/* Submission Coverage Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Reports Logged</p>
          <p className="font-display text-2xl font-bold text-[#0B1B3B] tabular-nums mt-1">{reports.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Pending Reviews</p>
          <p className="font-display text-2xl font-bold text-orange-700 tabular-nums mt-1">
            {reports.filter((r) => r.reviewStatus === 'Pending').length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Staff Not Yet Submitted Today</p>
          <p className="font-display text-2xl font-bold text-red-700 tabular-nums mt-1">
            {missingSubmissions.length}
          </p>
        </div>
      </div>

      {missingSubmissions.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-semibold text-slate-700 mb-2">Awaiting Today&apos;s Daily Work Update:</p>
          <p className="text-xs text-slate-600 leading-relaxed">
            {missingSubmissions.map((e) => `${e.fullName} (${e.employeeId})`).join(' · ')}
          </p>
        </div>
      )}

      <div className="space-y-3">
        {reports.map((r) => (
          <article key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="font-display font-semibold text-sm text-[#0B1B3B]">
                  {r.employeeName} <span className="font-mono text-slate-500">({r.employeeCode})</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {r.reportDate} · {r.taskCode ? `${r.taskCode} — ${r.taskTitle}` : 'General Work'} · Progress: {r.progressPercent}%
                </p>
              </div>
              <span
                className={`text-xs font-semibold ${
                  r.reviewStatus === 'Reviewed'
                    ? 'text-emerald-700'
                    : r.reviewStatus === 'Correction Requested'
                      ? 'text-red-700'
                      : 'text-orange-700'
                }`}
              >
                {r.reviewStatus}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
              <div>
                <p className="font-semibold text-slate-900">Work Completed</p>
                <p className="mt-1 leading-relaxed">{r.workCompleted}</p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Next Day Plan & Challenges</p>
                <p className="mt-1 leading-relaxed">
                  {r.nextDayPlan || 'No plan noted.'} {r.challenges ? `· Blockers: ${r.challenges}` : ''}
                </p>
              </div>
            </div>

            {r.reviewStatus === 'Pending' ? (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  value={commentById[r.id] ?? ''}
                  onChange={(e) => setCommentById({ ...commentById, [r.id]: e.target.value })}
                  placeholder="Add review note or feedback..."
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-300 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleReview(r.id, 'Reviewed')}
                  className="h-9 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>Mark Reviewed</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleReview(r.id, 'Correction Requested')}
                  className="h-9 px-3.5 rounded-lg border border-orange-300 text-orange-700 hover:bg-orange-50 text-xs font-semibold"
                >
                  Request Correction
                </button>
              </div>
            ) : (
              r.reviewComment && (
                <p className="text-xs text-slate-500 pt-1">
                  Reviewer note ({r.reviewerName}): {r.reviewComment}
                </p>
              )
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
