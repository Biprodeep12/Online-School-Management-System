const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDbPath = path.join(os.tmpdir(), `osms-test-${Date.now()}.sqlite`);
process.env.OSMS_DB_PATH = tempDbPath;

const { startServer } = require('../server');

async function runTests() {
  const { server, port } = await startServer(0);
  const baseUrl = `http://127.0.0.1:${port}`;

  async function api(method, endpoint, body) {
    const res = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  try {
    // 1. Health & Dashboard seed check
    const health = await api('GET', '/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.ok, true);

    const dash = await api('GET', '/api/dashboard');
    assert.equal(dash.status, 200);
    assert.ok(dash.data.counts.total_students >= 10, 'Expected seeded students');
    assert.ok(dash.data.counts.total_teachers >= 5, 'Expected seeded teachers');

    // 2. Module 1: Classes & Students CRUD
    const createdClass = await api('POST', '/api/classes', {
      name: 'Grade 12 - Engineering',
      section: 'A',
      room_number: 'Room 401',
      capacity: 30
    });
    assert.equal(createdClass.status, 201);
    const classId = createdClass.data.id;

    const updatedClass = await api('PUT', `/api/classes/${classId}`, {
      room_number: 'Room 402'
    });
    assert.equal(updatedClass.status, 200);
    assert.equal(updatedClass.data.room_number, 'Room 402');

    const createdStudent = await api('POST', '/api/students', {
      full_name: 'Test Student One',
      email: 'test.student@osms.edu',
      class_id: classId,
      gender: 'Female'
    });
    assert.equal(createdStudent.status, 201);
    const studentId = createdStudent.data.id;
    assert.equal(createdStudent.data.class_id, classId);

    const updatedStudent = await api('PUT', `/api/students/${studentId}`, {
      full_name: 'Test Student Updated',
      status: 'Active'
    });
    assert.equal(updatedStudent.status, 200);
    assert.equal(updatedStudent.data.full_name, 'Test Student Updated');

    // 3. Module 2: Teachers, Subjects & Assignments CRUD
    const createdTeacher = await api('POST', '/api/teachers', {
      full_name: 'Dr. Test Faculty',
      department: 'Engineering',
      email: 'faculty.test@osms.edu'
    });
    assert.equal(createdTeacher.status, 201);
    const teacherId = createdTeacher.data.id;

    const createdSubject = await api('POST', '/api/subjects', {
      code: 'ENG999',
      name: 'Software Engineering',
      department: 'Engineering',
      max_marks: 100,
      pass_marks: 40
    });
    assert.equal(createdSubject.status, 201);
    const subjectId = createdSubject.data.id;

    const createdAssign = await api('POST', '/api/assignments', {
      teacher_id: teacherId,
      subject_id: subjectId,
      class_id: classId,
      schedule: 'Mon / Wed · 11:00 AM'
    });
    assert.equal(createdAssign.status, 201);
    const assignId = createdAssign.data.id;

    const updatedAssign = await api('PUT', `/api/assignments/${assignId}`, {
      schedule: 'Tue / Thu · 02:00 PM'
    });
    assert.equal(updatedAssign.status, 200);
    assert.equal(updatedAssign.data.schedule, 'Tue / Thu · 02:00 PM');

    // 4. Module 3: Attendance Tracking CRUD (bulk + single + update + delete)
    const testDate = '2026-12-03';
    const bulkAtt = await api('POST', '/api/attendance/bulk', {
      class_id: classId,
      date: testDate,
      marked_by: 'Dr. Test Faculty',
      records: [{ student_id: studentId, status: 'Present', remarks: 'On time' }]
    });
    assert.equal(bulkAtt.status, 200);
    assert.equal(bulkAtt.data.saved, 1);

    const sheet = await api('GET', `/api/attendance/sheet?class_id=${classId}&date=${testDate}`);
    assert.equal(sheet.status, 200);
    assert.equal(sheet.data.roster.length, 1);
    assert.equal(sheet.data.roster[0].status, 'Present');
    const attendanceId = sheet.data.roster[0].attendance_id;

    const updatedAtt = await api('PUT', `/api/attendance/${attendanceId}`, {
      status: 'Late',
      remarks: 'Traffic delay'
    });
    assert.equal(updatedAtt.status, 200);
    assert.equal(updatedAtt.data.status, 'Late');

    // 5. Module 4: Marks & Gradebook CRUD + Auto-Grading + Report Card
    const createdMark = await api('POST', '/api/marks', {
      student_id: studentId,
      subject_id: subjectId,
      exam_type: 'Midterm',
      marks_obtained: 92,
      max_marks: 100,
      remarks: 'Excellent'
    });
    assert.equal(createdMark.status, 201);
    assert.equal(createdMark.data.percentage, 92);
    assert.equal(createdMark.data.grade, 'A+');
    assert.equal(createdMark.data.result_status, 'Pass');
    const markId = createdMark.data.id;

    const updatedMark = await api('PUT', `/api/marks/${markId}`, {
      marks_obtained: 35,
      max_marks: 100
    });
    assert.equal(updatedMark.status, 200);
    assert.equal(updatedMark.data.grade, 'F');
    assert.equal(updatedMark.data.result_status, 'Fail');

    // Validation check: marks > max_marks should return 400
    const badMark = await api('POST', '/api/marks', {
      student_id: studentId,
      subject_id: subjectId,
      exam_type: 'Final',
      marks_obtained: 120,
      max_marks: 100
    });
    assert.equal(badMark.status, 400);

    const reportCard = await api('GET', `/api/marks/report-card/${studentId}`);
    assert.equal(reportCard.status, 200);
    assert.equal(reportCard.data.entries.length, 1);
    assert.equal(reportCard.data.summary.failed_count, 1);

    // 6. Delete operations across all modules
    assert.equal((await api('DELETE', `/api/marks/${markId}`)).status, 200);
    assert.equal((await api('DELETE', `/api/attendance/${attendanceId}`)).status, 200);
    assert.equal((await api('DELETE', `/api/assignments/${assignId}`)).status, 200);
    assert.equal((await api('DELETE', `/api/subjects/${subjectId}`)).status, 200);
    assert.equal((await api('DELETE', `/api/teachers/${teacherId}`)).status, 200);
    assert.equal((await api('DELETE', `/api/students/${studentId}`)).status, 200);
    assert.equal((await api('DELETE', `/api/classes/${classId}`)).status, 200);

    // Verify 404 on deleted student
    assert.equal((await api('GET', `/api/students/${studentId}`)).status, 404);

    console.log('ALL OSMS API CRUD & AUTO-GRADING TESTS PASSED!');
  } finally {
    server.close();
    if (fs.existsSync(tempDbPath)) {
      fs.unlinkSync(tempDbPath);
    }
  }
}

runTests().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
