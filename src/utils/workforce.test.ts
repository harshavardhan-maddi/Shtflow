import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateWorkedMinutes,
  canActorApproveLeave,
  computeAttendanceStatus,
  getTargetWorkMinutes,
  isWeeklyOffDate,
  listUpcomingWeeklyOffDates,
  computeNotPunchedInCandidates,
  evaluateAbsenceRule,
  generateCsvContent,
  isBeforeStaffAdded,
  isWorkforceCandidate,
  maskMobileNumber,
  parseCsvEmployees,
  resolveLoginChannel,
  sanitizeLeaveForViewer,
  validateTaskTransition,
} from './workforce';

test('computeAttendanceStatus marks Present only once the target work time is reached', () => {
  // Reached the 8h target -> full day Present
  assert.equal(computeAttendanceStatus({ totalWorkedMinutes: 480, targetWorkMinutes: 480 }), 'Present');
  assert.equal(computeAttendanceStatus({ totalWorkedMinutes: 530, targetWorkMinutes: 480 }), 'Present');
  // Punched out before the target -> Partial
  assert.equal(computeAttendanceStatus({ totalWorkedMinutes: 479, targetWorkMinutes: 480 }), 'Partial');
  assert.equal(computeAttendanceStatus({ totalWorkedMinutes: 0, targetWorkMinutes: 480 }), 'Partial');
  // Per-employee target (e.g. 6h)
  assert.equal(computeAttendanceStatus({ totalWorkedMinutes: 360, targetWorkMinutes: 360 }), 'Present');
});

test('getTargetWorkMinutes uses daily working hours with an 8h fallback', () => {
  assert.equal(getTargetWorkMinutes({ dailyWorkingHours: 6 }), 360);
  assert.equal(getTargetWorkMinutes({ dailyWorkingHours: 0 }), 480);
  assert.equal(getTargetWorkMinutes({}), 480);
});

test('evaluateAbsenceRule never marks employee absent before configured attendance deadline', () => {
  assert.equal(
    evaluateAbsenceRule({
      workDate: '2026-11-25',
      todayIstDate: '2026-11-25',
      currentIstHHMM: '10:30',
      absenceDeadlineHHMM: '13:00',
      hasAttendanceRecord: false,
      isHoliday: false,
      isWeeklyOff: false,
      isOnApprovedLeave: false,
    }),
    'Pending',
  );

  assert.equal(
    evaluateAbsenceRule({
      workDate: '2026-11-25',
      todayIstDate: '2026-11-25',
      currentIstHHMM: '13:15',
      absenceDeadlineHHMM: '13:00',
      hasAttendanceRecord: false,
      isHoliday: false,
      isWeeklyOff: false,
      isOnApprovedLeave: false,
    }),
    'Absent',
  );

  assert.equal(
    evaluateAbsenceRule({
      workDate: '2026-11-25',
      todayIstDate: '2026-11-25',
      currentIstHHMM: '15:00',
      absenceDeadlineHHMM: '13:00',
      hasAttendanceRecord: false,
      isHoliday: true,
      isWeeklyOff: false,
      isOnApprovedLeave: false,
    }),
    'Holiday',
  );
});

test('canActorApproveLeave blocks self-approval and enforces team leader boundaries', () => {
  const selfAttempt = canActorApproveLeave({
    actorRole: 'super_admin',
    actorEmployeeId: 1,
    requesterEmployeeId: 1,
    requesterTeamLeaderId: null,
    hierarchy: 'team_leader_then_admin',
  });
  assert.equal(selfAttempt.allowed, false);

  const wrongLeader = canActorApproveLeave({
    actorRole: 'team_leader',
    actorEmployeeId: 2,
    requesterEmployeeId: 5,
    requesterTeamLeaderId: 3,
    hierarchy: 'team_leader_then_admin',
  });
  assert.equal(wrongLeader.allowed, false);

  const validLeader = canActorApproveLeave({
    actorRole: 'team_leader',
    actorEmployeeId: 3,
    requesterEmployeeId: 5,
    requesterTeamLeaderId: 3,
    hierarchy: 'team_leader_then_admin',
  });
  assert.equal(validLeader.allowed, true);
  assert.equal(validLeader.mode, 'recommend');
});

test('validateTaskTransition blocks staff from directly completing review-required tasks', () => {
  const blocked = validateTaskTransition({
    currentStatus: 'In Progress',
    nextStatus: 'Completed',
    actorRole: 'staff',
    requiresReview: true,
  });
  assert.equal(blocked.allowed, false);

  const allowedSubmit = validateTaskTransition({
    currentStatus: 'In Progress',
    nextStatus: 'Submitted for Review',
    actorRole: 'staff',
    requiresReview: true,
  });
  assert.equal(allowedSubmit.allowed, true);
});

test('sanitizeLeaveForViewer hides private leave reason from other staff members', () => {
  const leave = { employeeId: 10, reason: 'Medical surgery follow-up', contactDuringLeave: '9876543210' };
  const otherStaffView = sanitizeLeaveForViewer(leave, { employeeId: 11, roleSlug: 'staff' });
  assert.equal(otherStaffView.reason, 'Private (Approved Leave)');
  assert.equal(otherStaffView.contactDuringLeave, '');

  const adminView = sanitizeLeaveForViewer(leave, { employeeId: 1, roleSlug: 'super_admin' });
  assert.equal(adminView.reason, 'Medical surgery follow-up');
});

test('calculateWorkedMinutes, maskMobileNumber, CSV parse & generate work deterministically', () => {
  assert.equal(
    calculateWorkedMinutes('2026-11-25T04:00:00.000Z', '2026-11-25T13:00:00.000Z', 60),
    480,
  );
  assert.equal(maskMobileNumber('+91 9876543210'), '+91 ••••••3210');

  const csv = `fullName,employeeId,email,mobile,designation,department,role\nAarav Nair,SHT-2001,aarav@sht.in,9876501234,Software Engineer,Engineering,staff\nBad Row,,bad@sht.in,123,Dev,Eng,staff`;
  const parsed = parseCsvEmployees(csv);
  assert.equal(parsed.rows.length, 1);
  assert.equal(parsed.errors.length, 1);
  assert.equal(parsed.rows[0].employeeId, 'SHT-2001');

  const exported = generateCsvContent(['ID', 'Note'], [['SHT-1001', 'Hello, "World"']]);
  assert.equal(exported, 'ID,Note\nSHT-1001,"Hello, ""World"""');
});

test('never marks attendance or absence before the staff member was added', () => {
  assert.equal(isBeforeStaffAdded('2026-11-20', '2026-11-25', '2026-11-25'), true);
  assert.equal(isBeforeStaffAdded('2026-11-25', '2026-11-25', '2026-11-25'), false);

  assert.equal(
    evaluateAbsenceRule({
      workDate: '2026-11-20',
      todayIstDate: '2026-11-26',
      currentIstHHMM: '15:00',
      absenceDeadlineHHMM: '13:00',
      hasAttendanceRecord: false,
      isHoliday: false,
      isWeeklyOff: false,
      isOnApprovedLeave: false,
      staffAddedDate: '2026-11-25',
      dateOfJoining: '2026-11-25',
    }),
    'No Record',
  );
});

test('isWorkforceCandidate excludes root super_admin and resolveLoginChannel routes unified logins', () => {
  assert.equal(isWorkforceCandidate({ roleSlug: 'super_admin' }), false);
  assert.equal(isWorkforceCandidate({ roleSlug: 'admin_hr' }), true);
  assert.equal(isWorkforceCandidate({ roleSlug: 'team_leader' }), true);
  assert.equal(isWorkforceCandidate({ roleSlug: 'staff' }), true);

  assert.equal(resolveLoginChannel('super_admin'), 'web');
  assert.equal(resolveLoginChannel('admin_hr'), 'web');
  assert.equal(resolveLoginChannel('team_leader'), 'web');
  assert.equal(resolveLoginChannel('staff'), 'mobile');
});

test('computeNotPunchedInCandidates returns only active unpunched candidates with accurate Pending/Absent status', () => {
  const sampleEmployees = [
    {
      id: 1,
      employeeId: 'SASHT',
      fullName: 'Super Admin',
      designation: 'Director',
      department: 'Executive',
      roleSlug: 'super_admin',
      teamId: null,
      shiftStartTime: '09:30',
      shiftEndTime: '18:30',
      mobileMasked: '+91 ••••••0000',
      status: 'Active',
      dateOfJoining: '2026-11-01',
    },
    {
      id: 2,
      employeeId: 'SHT-101',
      fullName: 'Aarav Pending',
      designation: 'Engineer',
      department: 'Engineering',
      roleSlug: 'staff',
      teamId: 10,
      shiftStartTime: '09:30',
      shiftEndTime: '18:30',
      mobileMasked: '+91 ••••••1111',
      status: 'Active',
      dateOfJoining: '2026-11-20',
    },
    {
      id: 3,
      employeeId: 'SHT-102',
      fullName: 'Meera Punched',
      designation: 'Designer',
      department: 'Product',
      roleSlug: 'staff',
      teamId: 10,
      shiftStartTime: '09:30',
      shiftEndTime: '18:30',
      mobileMasked: '+91 ••••••2222',
      status: 'Active',
      dateOfJoining: '2026-11-20',
    },
    {
      id: 4,
      employeeId: 'SHT-103',
      fullName: 'Kiran Leave',
      designation: 'QA',
      department: 'Engineering',
      roleSlug: 'staff',
      teamId: 10,
      shiftStartTime: '09:30',
      shiftEndTime: '18:30',
      mobileMasked: '+91 ••••••3333',
      status: 'Active',
      dateOfJoining: '2026-11-20',
    },
    {
      id: 5,
      employeeId: 'SHT-104',
      fullName: 'Past Member',
      designation: 'Ops',
      department: 'Operations',
      roleSlug: 'staff',
      teamId: null,
      shiftStartTime: '09:30',
      shiftEndTime: '18:30',
      mobileMasked: '+91 ••••••4444',
      status: 'Shutdown',
      dateOfJoining: '2026-11-20',
    },
  ];

  const teamMap = new Map([[10, 'Core Platform']]);
  const todayAtt = new Map([
    [3, { status: 'Present', firstPunchInAt: '2026-11-28T04:00:00.000Z' }],
  ]);

  // Before absence deadline -> Pending
  const morning = computeNotPunchedInCandidates({
    employees: sampleEmployees,
    todayIstDate: '2026-11-28',
    currentIstHHMM: '10:15',
    absenceDeadlineHHMM: '13:00',
    todayAttendanceByEmpId: todayAtt,
    activeSessionEmpIds: new Set([3]),
    approvedLeaveEmpIds: new Set([4]),
    isTodayHoliday: false,
    teamNameById: teamMap,
  });
  assert.equal(morning.length, 1);
  assert.equal(morning[0].employeeId, 'SHT-101');
  assert.equal(morning[0].teamName, 'Core Platform');
  assert.equal(morning[0].attendanceState, 'Pending');

  // After absence deadline -> still listed with Absent status so admin can see them
  const afternoon = computeNotPunchedInCandidates({
    employees: sampleEmployees,
    todayIstDate: '2026-11-28',
    currentIstHHMM: '14:30',
    absenceDeadlineHHMM: '13:00',
    todayAttendanceByEmpId: todayAtt,
    activeSessionEmpIds: new Set([3]),
    approvedLeaveEmpIds: new Set([4]),
    isTodayHoliday: false,
    teamNameById: teamMap,
  });
  assert.equal(afternoon.length, 1);
  assert.equal(afternoon[0].attendanceState, 'Absent');

  // Organisation holiday -> empty
  const holidayList = computeNotPunchedInCandidates({
    employees: sampleEmployees,
    todayIstDate: '2026-11-28',
    currentIstHHMM: '10:15',
    absenceDeadlineHHMM: '13:00',
    todayAttendanceByEmpId: todayAtt,
    activeSessionEmpIds: new Set([3]),
    approvedLeaveEmpIds: new Set([4]),
    isTodayHoliday: true,
    teamNameById: teamMap,
  });
  assert.equal(holidayList.length, 0);
});



test('every Sunday (and only Sunday) is a fixed weekly off', () => {
  assert.equal(isWeeklyOffDate('2026-11-29'), true); // Sunday
  assert.equal(isWeeklyOffDate('2026-11-28'), false); // Saturday is a working day
  assert.equal(isWeeklyOffDate('2026-11-30'), false); // Monday
  assert.equal(isWeeklyOffDate('2027-01-03'), true); // Sunday across a year boundary
});

test('listUpcomingWeeklyOffDates lists the coming Sundays', () => {
  assert.deepEqual(listUpcomingWeeklyOffDates('2026-11-28', 14), ['2026-11-29', '2026-12-06']);
  assert.deepEqual(listUpcomingWeeklyOffDates('2026-11-30', 6), ['2026-12-06']);
});
