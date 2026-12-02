window.OSMS = window.OSMS || {};
window.OSMS.views = window.OSMS.views || {};

window.OSMS.views.overview = {
  async render(container, app) {
    const { role } = app.state;
    const { escapeHtml, statusBadge, gradeBadge } = window.OSMS.utils;

    if (role === 'admin') {
      const dash = await window.OSMS.api.get('/api/dashboard');
      const totalMarks = (dash.grade_distribution || []).reduce((acc, row) => acc + Number(row.count), 0) || 1;
      const todayAtt = dash.today_attendance || {};

      container.innerHTML = `
        <div class="section-header">
          <div>
            <h2 class="section-title">Admin Overview</h2>
            <p class="section-subtitle">Real-time academic metrics, enrollment summary, attendance, and gradebook analytics.</p>
          </div>
          <div class="btn-group">
            <button class="btn btn-primary" data-jump="students">+ Manage Students</button>
            <button class="btn btn-secondary" data-jump="attendance">Mark Attendance</button>
            <button class="btn btn-secondary" data-jump="gradebook">Enter Marks</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Total Students</div>
            <div class="kpi-value">${dash.counts.total_students}</div>
            <div class="kpi-meta">${dash.counts.active_students} active across ${dash.counts.total_classes} classes</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Faculty & Assignments</div>
            <div class="kpi-value">${dash.counts.total_teachers}</div>
            <div class="kpi-meta">${dash.counts.total_subjects} subjects · ${dash.counts.total_assignments} class mappings</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Overall Attendance Rate</div>
            <div class="kpi-value">${dash.attendance_rate}%</div>
            <div class="kpi-meta">Today (${escapeHtml(dash.today)}): ${todayAtt.present_count || 0} present, ${todayAtt.absent_count || 0} absent</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Gradebook Performance</div>
            <div class="kpi-value">${dash.grade_stats.average_percentage || 0}%</div>
            <div class="kpi-meta">${dash.grade_stats.pass_rate || 0}% pass rate (${dash.grade_stats.total_entries || 0} records)</div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Classes & Enrollment</h3>
              <button class="btn btn-ghost btn-sm" data-jump="students">Manage Classes</button>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Room</th>
                    <th>Students</th>
                    <th>Subjects Assigned</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    dash.class_breakdown.length === 0
                      ? '<tr><td colspan="4" class="empty-state">No classes created yet.</td></tr>'
                      : dash.class_breakdown
                          .map(
                            (c) => `
                            <tr>
                              <td><strong>${escapeHtml(c.name)}</strong></td>
                              <td>${escapeHtml(c.room_number || '—')}</td>
                              <td>${c.student_count} / ${c.capacity}</td>
                              <td><span class="badge badge-primary">${c.assignment_count} subjects</span></td>
                            </tr>
                          `
                          )
                          .join('')
                  }
                </tbody>
              </table>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 class="card-title">Grade Distribution</h3>
              <button class="btn btn-ghost btn-sm" data-jump="gradebook">Open Gradebook</button>
            </div>
            <div class="card-body">
              ${
                dash.grade_distribution.length === 0
                  ? '<div class="empty-state">No marks recorded yet.</div>'
                  : dash.grade_distribution
                      .map((g) => {
                        const pct = Math.round((g.count / totalMarks) * 100);
                        return `
                          <div class="bar-row">
                            <div class="bar-label">${gradeBadge(g.grade)}</div>
                            <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
                            <div class="bar-count">${g.count} (${pct}%)</div>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Recent Daily Attendance Summary</h3>
            <button class="btn btn-ghost btn-sm" data-jump="attendance">View Attendance Log</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Total Marked</th>
                  <th>Present</th>
                  <th>Late</th>
                  <th>Absent</th>
                  <th>Excused</th>
                </tr>
              </thead>
              <tbody>
                ${
                  dash.recent_attendance.length === 0
                    ? '<tr><td colspan="6" class="empty-state">No attendance records yet.</td></tr>'
                    : dash.recent_attendance
                        .map(
                          (r) => `
                          <tr>
                            <td><strong>${escapeHtml(r.date)}</strong></td>
                            <td>${r.total}</td>
                            <td><span class="badge badge-success">${r.present}</span></td>
                            <td><span class="badge badge-warning">${r.late}</span></td>
                            <td><span class="badge badge-danger">${r.absent}</span></td>
                            <td><span class="badge badge-info">${r.excused}</span></td>
                          </tr>
                        `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-jump]').forEach((btn) => {
        btn.addEventListener('click', () => app.switchModule(btn.dataset.jump));
      });
      return;
    }

    if (role === 'teacher') {
      const teacher = app.getCurrentTeacher();
      if (!teacher) {
        container.innerHTML = '<div class="card card-body empty-state">No teachers found. Switch to Admin to add a teacher first.</div>';
        return;
      }

      const [assignments, students] = await Promise.all([
        window.OSMS.api.get(`/api/assignments?teacher_id=${teacher.id}`),
        window.OSMS.api.get('/api/students')
      ]);

      const assignedClassIds = new Set(assignments.map((a) => a.class_id));
      const myStudents = students.filter((s) => assignedClassIds.has(s.class_id));

      container.innerHTML = `
        <div class="section-header">
          <div>
            <h2 class="section-title">Welcome, ${escapeHtml(teacher.full_name)}</h2>
            <p class="section-subtitle">${escapeHtml(teacher.employee_code)} · ${escapeHtml(teacher.department)} Department · ${escapeHtml(teacher.qualification || 'Faculty')}</p>
          </div>
          <div class="btn-group">
            <button class="btn btn-primary" data-jump="attendance">Mark Daily Attendance</button>
            <button class="btn btn-secondary" data-jump="gradebook">Enter Student Marks</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Assigned Subjects & Classes</div>
            <div class="kpi-value">${assignments.length}</div>
            <div class="kpi-meta">Across ${assignedClassIds.size} distinct classes</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Students Taught</div>
            <div class="kpi-value">${myStudents.length}</div>
            <div class="kpi-meta">Enrolled in your assigned classes</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Faculty Status</div>
            <div class="kpi-value" style="font-size:20px;margin-top:10px;">${statusBadge(teacher.status)}</div>
            <div class="kpi-meta">${escapeHtml(teacher.email)}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">My Assigned Teaching Schedule</h3>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Subject Code</th>
                  <th>Subject Name</th>
                  <th>Schedule</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${
                  assignments.length === 0
                    ? '<tr><td colspan="5" class="empty-state">No classes assigned to this teacher yet.</td></tr>'
                    : assignments
                        .map(
                          (a) => `
                          <tr>
                            <td><strong>${escapeHtml(a.class_name)}</strong></td>
                            <td><span class="badge badge-neutral">${escapeHtml(a.subject_code)}</span></td>
                            <td>${escapeHtml(a.subject_name)}</td>
                            <td>${escapeHtml(a.schedule)}</td>
                            <td>
                              <div class="btn-group">
                                <button class="btn btn-secondary btn-sm" data-quick-att="${a.class_id}">Attendance</button>
                                <button class="btn btn-primary btn-sm" data-quick-marks="${a.class_id}:${a.subject_id}">Gradebook</button>
                              </div>
                            </td>
                          </tr>
                        `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('[data-jump]').forEach((btn) => {
        btn.addEventListener('click', () => app.switchModule(btn.dataset.jump));
      });
      container.querySelectorAll('[data-quick-att]').forEach((btn) => {
        btn.addEventListener('click', () => {
          app.state.attendanceFilters.class_id = btn.dataset.quickAtt;
          app.switchModule('attendance');
        });
      });
      container.querySelectorAll('[data-quick-marks]').forEach((btn) => {
        const [classId, subjectId] = btn.dataset.quickMarks.split(':');
        btn.addEventListener('click', () => {
          app.state.gradebookFilters.class_id = classId;
          app.state.gradebookFilters.subject_id = subjectId;
          app.switchModule('gradebook');
        });
      });
      return;
    }

    // Student Role Overview
    const student = app.getCurrentStudent();
    if (!student) {
      container.innerHTML = '<div class="card card-body empty-state">No students found. Switch to Admin to add a student first.</div>';
      return;
    }

    const [profile, report] = await Promise.all([
      window.OSMS.api.get(`/api/students/${student.id}`),
      window.OSMS.api.get(`/api/marks/report-card/${student.id}`)
    ]);

    const att = profile.attendance_summary || { total: 0, present: 0, absent: 0, late: 0, excused: 0 };
    const attPct = att.total > 0 ? Math.round(((Number(att.present) + Number(att.late)) / Number(att.total)) * 1000) / 10 : 0;

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">${escapeHtml(profile.full_name)} — Student Portal</h2>
          <p class="section-subtitle">Roll No: ${escapeHtml(profile.roll_no)} · ${escapeHtml(profile.class_name || 'Unassigned Class')} · Room ${escapeHtml(profile.room_number || 'TBA')}</p>
        </div>
        <div class="btn-group">
          <button class="btn btn-secondary" data-jump="attendance">View My Attendance</button>
          <button class="btn btn-primary" data-jump="gradebook">Open Report Card</button>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Attendance Rate</div>
          <div class="kpi-value">${attPct}%</div>
          <div class="kpi-meta">${att.present || 0} present · ${att.late || 0} late · ${att.absent || 0} absent</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Overall Average</div>
          <div class="kpi-value">${report.summary.overall_percentage}%</div>
          <div class="kpi-meta">Overall Grade: ${report.summary.overall_grade} · GPA ${report.summary.overall_gpa}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Subjects Enrolled</div>
          <div class="kpi-value">${profile.assignments.length}</div>
          <div class="kpi-meta">${report.summary.passed_count} passed · ${report.summary.failed_count} failed</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Enrollment Status</div>
          <div class="kpi-value" style="font-size:20px;margin-top:10px;">${statusBadge(profile.status)}</div>
          <div class="kpi-meta">Guardian: ${escapeHtml(profile.guardian_name || '—')}</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">My Subjects & Class Teachers</h3>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Subject</th>
                <th>Assigned Teacher</th>
                <th>Schedule</th>
                <th>Contact</th>
              </tr>
            </thead>
            <tbody>
              ${
                profile.assignments.length === 0
                  ? '<tr><td colspan="5" class="empty-state">No subjects assigned to your class yet.</td></tr>'
                  : profile.assignments
                      .map(
                        (a) => `
                        <tr>
                          <td><span class="badge badge-neutral">${escapeHtml(a.subject_code)}</span></td>
                          <td><strong>${escapeHtml(a.subject_name)}</strong></td>
                          <td>${escapeHtml(a.teacher_name)}</td>
                          <td>${escapeHtml(a.schedule)}</td>
                          <td>${escapeHtml(a.teacher_email || '—')}</td>
                        </tr>
                      `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => app.switchModule(btn.dataset.jump));
    });
  }
};
