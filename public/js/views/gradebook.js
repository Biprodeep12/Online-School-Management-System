window.OSMS = window.OSMS || {};
window.OSMS.views = window.OSMS.views || {};

window.OSMS.views.gradebook = {
  subtab: 'ledger',

  async render(container, app) {
    const { role, gradebookFilters } = app.state;
    const { escapeHtml, statusBadge, gradeBadge } = window.OSMS.utils;

    if (role === 'student') {
      await this.renderStudentReportCard(container, app, escapeHtml, statusBadge, gradeBadge);
      return;
    }

    const [classes, subjects, students] = await Promise.all([
      window.OSMS.api.get('/api/classes'),
      window.OSMS.api.get('/api/subjects'),
      window.OSMS.api.get('/api/students')
    ]);

    let allowedAssignments = null;
    if (role === 'teacher') {
      const teacher = app.getCurrentTeacher();
      if (teacher) {
        allowedAssignments = await window.OSMS.api.get(`/api/assignments?teacher_id=${teacher.id}`);
      } else {
        allowedAssignments = [];
      }
    }

    const query = new URLSearchParams();
    if (gradebookFilters.class_id) query.set('class_id', gradebookFilters.class_id);
    if (gradebookFilters.subject_id) query.set('subject_id', gradebookFilters.subject_id);
    if (gradebookFilters.exam_type) query.set('exam_type', gradebookFilters.exam_type);

    let marks = await window.OSMS.api.get(`/api/marks?${query.toString()}`);

    if (allowedAssignments) {
      const pairSet = new Set(allowedAssignments.map((a) => `${a.class_id}:${a.subject_id}`));
      marks = marks.filter((m) => pairSet.has(`${m.class_id}:${m.subject_id}`));
    }

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Marks & Gradebook Management</h2>
          <p class="section-subtitle">Enter, update, and delete student marks with automatic percentage, letter grade, GPA, and Pass/Fail calculation.</p>
        </div>
        <div class="btn-group">
          <button class="btn btn-primary" id="addMarkBtn">+ Enter Single Mark</button>
        </div>
      </div>

      <div class="subtabs">
        <button class="subtab ${this.subtab === 'ledger' ? 'active' : ''}" data-subtab="ledger">Gradebook Ledger (${marks.length})</button>
        <button class="subtab ${this.subtab === 'bulk' ? 'active' : ''}" data-subtab="bulk">Bulk Class Entry</button>
      </div>

      <div id="gradebookBody"></div>
    `;

    container.querySelectorAll('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.subtab = btn.dataset.subtab;
        app.renderCurrentView();
      });
    });

    container.querySelector('#addMarkBtn').addEventListener('click', () => {
      this.openMarkModal(null, { students, subjects, allowedAssignments }, app);
    });

    const body = container.querySelector('#gradebookBody');
    if (this.subtab === 'bulk') {
      await this.renderBulkEntry(body, { classes, subjects, students, allowedAssignments }, gradebookFilters, app, escapeHtml, gradeBadge, statusBadge);
    } else {
      this.renderLedger(body, marks, { classes, subjects, students, allowedAssignments }, gradebookFilters, app, escapeHtml, gradeBadge, statusBadge);
    }
  },

  renderLedger(body, marks, refs, filters, app, escapeHtml, gradeBadge, statusBadge) {
    const { classes, subjects, students, allowedAssignments } = refs;
    const classOptions = allowedAssignments
      ? classes.filter((c) => allowedAssignments.some((a) => a.class_id === c.id))
      : classes;
    const subjectOptions = allowedAssignments
      ? subjects.filter((s) => allowedAssignments.some((a) => a.subject_id === s.id))
      : subjects;

    body.innerHTML = `
      <div class="card">
        <div class="card-body" style="padding-bottom:8px;">
          <div class="toolbar">
            <select class="select" id="gbClassFilter">
              <option value="">All Classes</option>
              ${classOptions
                .map(
                  (c) =>
                    `<option value="${c.id}" ${String(filters.class_id || '') === String(c.id) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                )
                .join('')}
            </select>
            <select class="select" id="gbSubjectFilter">
              <option value="">All Subjects</option>
              ${subjectOptions
                .map(
                  (s) =>
                    `<option value="${s.id}" ${String(filters.subject_id || '') === String(s.id) ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`
                )
                .join('')}
            </select>
            <select class="select" id="gbExamFilter">
              <option value="">All Exams</option>
              ${['Midterm', 'Final', 'Unit Test', 'Assignment']
                .map((ex) => `<option value="${ex}" ${filters.exam_type === ex ? 'selected' : ''}>${ex}</option>`)
                .join('')}
            </select>
            <button class="btn btn-ghost btn-sm" id="clearGbFiltersBtn">Reset Filters</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Class</th>
                <th>Subject</th>
                <th>Exam</th>
                <th>Score</th>
                <th>Percentage</th>
                <th>Grade</th>
                <th>Result</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                marks.length === 0
                  ? '<tr><td colspan="9" class="empty-state">No marks found for the selected filters.</td></tr>'
                  : marks
                      .map(
                        (m) => `
                        <tr>
                          <td>
                            <div style="font-weight:600;">${escapeHtml(m.student_name)}</div>
                            <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(m.roll_no)}</div>
                          </td>
                          <td>${escapeHtml(m.class_name || '—')}</td>
                          <td><span class="badge badge-neutral">${escapeHtml(m.subject_code)}</span> ${escapeHtml(m.subject_name)}</td>
                          <td>${escapeHtml(m.exam_type)}</td>
                          <td><strong>${m.marks_obtained}</strong> / ${m.max_marks}</td>
                          <td>${m.percentage}%</td>
                          <td>${gradeBadge(m.grade)}</td>
                          <td>${statusBadge(m.result_status)}</td>
                          <td>
                            <div class="btn-group">
                              <button class="btn btn-secondary btn-sm" data-report-student="${m.student_id}">Report</button>
                              <button class="btn btn-secondary btn-sm" data-edit-mark="${m.id}">Edit</button>
                              <button class="btn btn-danger-soft btn-sm" data-del-mark="${m.id}">Delete</button>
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

    body.querySelector('#gbClassFilter').addEventListener('change', (e) => {
      filters.class_id = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#gbSubjectFilter').addEventListener('change', (e) => {
      filters.subject_id = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#gbExamFilter').addEventListener('change', (e) => {
      filters.exam_type = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#clearGbFiltersBtn').addEventListener('click', () => {
      filters.class_id = '';
      filters.subject_id = '';
      filters.exam_type = '';
      app.renderCurrentView();
    });

    body.querySelectorAll('[data-report-student]').forEach((btn) => {
      btn.addEventListener('click', () => this.openReportCardModal(Number(btn.dataset.reportStudent), app));
    });
    body.querySelectorAll('[data-edit-mark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = marks.find((x) => x.id === Number(btn.dataset.editMark));
        if (rec) this.openMarkModal(rec, { students, subjects, allowedAssignments }, app);
      });
    });
    body.querySelectorAll('[data-del-mark]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = marks.find((x) => x.id === Number(btn.dataset.delMark));
        if (!rec) return;
        app.confirmDelete(
          `Delete ${rec.exam_type} marks for ${rec.student_name} (${rec.subject_name})?`,
          'This mark entry will be permanently removed from the gradebook.',
          async () => {
            await window.OSMS.api.del(`/api/marks/${rec.id}`);
            app.toast('Mark entry deleted', 'success');
            await app.renderCurrentView();
          }
        );
      });
    });
  },

  async renderBulkEntry(body, refs, filters, app, escapeHtml, gradeBadge, statusBadge) {
    const { classes, subjects, students, allowedAssignments } = refs;
    const classOptions = allowedAssignments
      ? classes.filter((c) => allowedAssignments.some((a) => a.class_id === c.id))
      : classes;

    if (classOptions.length === 0 || subjects.length === 0) {
      body.innerHTML = '<div class="card card-body empty-state">No classes or subjects available for bulk grading.</div>';
      return;
    }

    const selectedClassId = filters.bulkClassId || String(classOptions[0].id);
    const subjectOptions = allowedAssignments
      ? subjects.filter((s) => allowedAssignments.some((a) => String(a.class_id) === String(selectedClassId) && a.subject_id === s.id))
      : subjects;

    const selectedSubject =
      subjectOptions.find((s) => String(s.id) === String(filters.bulkSubjectId)) || subjectOptions[0] || subjects[0];
    const selectedExam = filters.bulkExam || 'Midterm';
    const maxMarks = filters.bulkMaxMarks || (selectedSubject ? selectedSubject.max_marks : 100);

    const existingMarks = await window.OSMS.api.get(
      `/api/marks?class_id=${selectedClassId}&subject_id=${selectedSubject.id}&exam_type=${encodeURIComponent(selectedExam)}`
    );
    const existingByStudent = new Map(existingMarks.map((m) => [m.student_id, m]));

    const classStudents = students.filter((s) => String(s.class_id) === String(selectedClassId) && s.status === 'Active');

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="toolbar" style="margin-bottom:0;">
            <select class="select" id="bulkClassSel">
              ${classOptions
                .map((c) => `<option value="${c.id}" ${String(c.id) === String(selectedClassId) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`)
                .join('')}
            </select>
            <select class="select" id="bulkSubjectSel">
              ${subjectOptions
                .map(
                  (s) =>
                    `<option value="${s.id}" ${selectedSubject && s.id === selectedSubject.id ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`
                )
                .join('')}
            </select>
            <select class="select" id="bulkExamSel">
              ${['Midterm', 'Final', 'Unit Test', 'Assignment']
                .map((ex) => `<option value="${ex}" ${selectedExam === ex ? 'selected' : ''}>${ex}</option>`)
                .join('')}
            </select>
            <label style="font-size:12.5px;font-weight:600;color:var(--text-muted);">Max Marks:</label>
            <input type="number" class="input" id="bulkMaxInput" min="1" max="1000" value="${maxMarks}" style="width:90px;" />
          </div>
          <button type="button" class="btn btn-primary" id="saveBulkMarksBtn">Save Class Marks</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Roll No</th>
                <th>Student</th>
                <th>Marks Obtained (out of ${maxMarks})</th>
                <th>Auto Percentage</th>
                <th>Auto Grade</th>
                <th>Auto Result</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${
                classStudents.length === 0
                  ? '<tr><td colspan="7" class="empty-state">No active students in this class.</td></tr>'
                  : classStudents
                      .map((st) => {
                        const existing = existingByStudent.get(st.id);
                        const val = existing ? existing.marks_obtained : '';
                        const calc = existing ? existing : null;
                        return `
                          <tr data-bulk-student="${st.id}">
                            <td><strong>${escapeHtml(st.roll_no)}</strong></td>
                            <td>${escapeHtml(st.full_name)}</td>
                            <td>
                              <input type="number" step="0.5" min="0" max="${maxMarks}" class="input bulk-score-input" value="${val}" placeholder="0 - ${maxMarks}" style="width:110px;" />
                            </td>
                            <td class="bulk-pct-cell">${calc ? `${calc.percentage}%` : '—'}</td>
                            <td class="bulk-grade-cell">${calc ? gradeBadge(calc.grade) : '—'}</td>
                            <td class="bulk-result-cell">${calc ? statusBadge(calc.result_status) : '—'}</td>
                            <td>
                              <input type="text" class="input bulk-remark-input" value="${escapeHtml(existing ? existing.remarks : '')}" placeholder="Optional note..." style="width:100%;min-width:140px;" />
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    `;

    body.querySelector('#bulkClassSel').addEventListener('change', (e) => {
      filters.bulkClassId = e.target.value;
      filters.bulkSubjectId = '';
      app.renderCurrentView();
    });
    body.querySelector('#bulkSubjectSel').addEventListener('change', (e) => {
      filters.bulkSubjectId = e.target.value;
      const sub = subjects.find((s) => String(s.id) === String(e.target.value));
      filters.bulkMaxMarks = sub ? sub.max_marks : 100;
      app.renderCurrentView();
    });
    body.querySelector('#bulkExamSel').addEventListener('change', (e) => {
      filters.bulkExam = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#bulkMaxInput').addEventListener('change', (e) => {
      filters.bulkMaxMarks = Number(e.target.value) || 100;
      app.renderCurrentView();
    });

    // Live auto-calculation as marks are typed
    body.querySelectorAll('tr[data-bulk-student]').forEach((row) => {
      const scoreInput = row.querySelector('.bulk-score-input');
      scoreInput.addEventListener('input', () => {
        const currentMax = Number(body.querySelector('#bulkMaxInput').value) || 100;
        const pctCell = row.querySelector('.bulk-pct-cell');
        const gradeCell = row.querySelector('.bulk-grade-cell');
        const resCell = row.querySelector('.bulk-result-cell');

        if (scoreInput.value === '') {
          pctCell.textContent = '—';
          gradeCell.textContent = '—';
          resCell.textContent = '—';
          return;
        }
        const calc = window.OSMS.grading.calculate(scoreInput.value, currentMax);
        if (!calc) {
          pctCell.textContent = 'Invalid';
          gradeCell.innerHTML = '<span class="badge badge-danger">ERR</span>';
          resCell.textContent = '—';
          return;
        }
        pctCell.textContent = `${calc.percentage}%`;
        gradeCell.innerHTML = gradeBadge(calc.grade);
        resCell.innerHTML = statusBadge(calc.result_status);
      });
    });

    body.querySelector('#saveBulkMarksBtn').addEventListener('click', async () => {
      const currentMax = Number(body.querySelector('#bulkMaxInput').value) || 100;
      const records = [];
      body.querySelectorAll('tr[data-bulk-student]').forEach((row) => {
        const val = row.querySelector('.bulk-score-input').value;
        if (val !== '') {
          records.push({
            student_id: Number(row.dataset.bulkStudent),
            marks_obtained: Number(val),
            remarks: row.querySelector('.bulk-remark-input').value
          });
        }
      });

      if (records.length === 0) {
        app.toast('Enter marks for at least one student before saving.', 'error');
        return;
      }

      try {
        const res = await window.OSMS.api.post('/api/marks/bulk', {
          subject_id: selectedSubject.id,
          exam_type: selectedExam,
          max_marks: currentMax,
          records
        });
        app.toast(`Saved & auto-graded ${res.saved} student mark(s)`, 'success');
        await app.renderCurrentView();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  },

  openMarkModal(mark, refs, app) {
    const { escapeHtml, gradeBadge, statusBadge } = window.OSMS.utils;
    const isEdit = Boolean(mark);
    const { students, subjects, allowedAssignments } = refs;

    const selectableStudents = allowedAssignments
      ? students.filter((s) => allowedAssignments.some((a) => a.class_id === s.class_id))
      : students;
    const selectableSubjects = allowedAssignments
      ? subjects.filter((sub) => allowedAssignments.some((a) => a.subject_id === sub.id))
      : subjects;

    const initialMax = mark ? mark.max_marks : selectableSubjects[0] ? selectableSubjects[0].max_marks : 100;

    const html = `
      <form id="markModalForm">
        <div class="form-grid">
          <div class="form-field full">
            <label for="mkStudent">Student *</label>
            <select class="select" id="mkStudent" ${isEdit ? 'disabled' : ''} required>
              ${selectableStudents
                .map(
                  (s) =>
                    `<option value="${s.id}" ${mark && mark.student_id === s.id ? 'selected' : ''}>${escapeHtml(s.roll_no)} — ${escapeHtml(s.full_name)} (${escapeHtml(s.class_name || 'Unassigned')})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="mkSubject">Subject *</label>
            <select class="select" id="mkSubject" ${isEdit ? 'disabled' : ''} required>
              ${selectableSubjects
                .map(
                  (s) =>
                    `<option value="${s.id}" ${mark && mark.subject_id === s.id ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="mkExamType">Exam Type *</label>
            <select class="select" id="mkExamType" ${isEdit ? 'disabled' : ''}>
              ${['Midterm', 'Final', 'Unit Test', 'Assignment']
                .map((ex) => `<option value="${ex}" ${mark && mark.exam_type === ex ? 'selected' : ''}>${ex}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="mkObtained">Marks Obtained *</label>
            <input type="number" step="0.5" min="0" class="input" id="mkObtained" required value="${mark ? mark.marks_obtained : ''}" placeholder="e.g., 87" />
          </div>
          <div class="form-field">
            <label for="mkMax">Max Marks *</label>
            <input type="number" step="1" min="1" class="input" id="mkMax" required value="${initialMax}" />
          </div>
          <div class="form-field full">
            <label>Live Auto-Calculated Grade Preview</label>
            <div class="live-preview-box" id="markLivePreview">
              <span>Enter marks above to preview auto-calculated grade & result.</span>
            </div>
          </div>
          <div class="form-field full">
            <label for="mkRemarks">Teacher Remarks</label>
            <input type="text" class="input" id="mkRemarks" value="${escapeHtml(mark ? mark.remarks : '')}" placeholder="Optional feedback..." />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelMarkBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Update Marks' : 'Save & Calculate Grade'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? 'Edit Student Marks' : 'Enter Student Marks', html);

    const obtainedInput = document.getElementById('mkObtained');
    const maxInput = document.getElementById('mkMax');
    const previewBox = document.getElementById('markLivePreview');

    const updatePreview = () => {
      if (obtainedInput.value === '') {
        previewBox.innerHTML = '<span>Enter marks above to preview auto-calculated grade & result.</span>';
        return;
      }
      const calc = window.OSMS.grading.calculate(obtainedInput.value, maxInput.value);
      if (!calc) {
        previewBox.innerHTML = '<span style="color:var(--danger);font-weight:600;">Marks must be between 0 and Max Marks.</span>';
        return;
      }
      previewBox.innerHTML = `
        <div><strong>Percentage:</strong> ${calc.percentage}%</div>
        <div><strong>Grade:</strong> ${gradeBadge(calc.grade)} (${calc.gpa_points} GPA)</div>
        <div><strong>Status:</strong> ${statusBadge(calc.result_status)}</div>
      `;
    };

    obtainedInput.addEventListener('input', updatePreview);
    maxInput.addEventListener('input', updatePreview);
    updatePreview();

    document.getElementById('cancelMarkBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('markModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/marks/${mark.id}`, {
            marks_obtained: Number(obtainedInput.value),
            max_marks: Number(maxInput.value),
            remarks: document.getElementById('mkRemarks').value
          });
          app.toast('Marks updated & grade recalculated', 'success');
        } else {
          await window.OSMS.api.post('/api/marks', {
            student_id: Number(document.getElementById('mkStudent').value),
            subject_id: Number(document.getElementById('mkSubject').value),
            exam_type: document.getElementById('mkExamType').value,
            marks_obtained: Number(obtainedInput.value),
            max_marks: Number(maxInput.value),
            remarks: document.getElementById('mkRemarks').value
          });
          app.toast('Marks saved & auto-graded', 'success');
        }
        app.closeModal();
        await app.renderCurrentView();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  },

  async openReportCardModal(studentId, app) {
    const { escapeHtml, gradeBadge, statusBadge } = window.OSMS.utils;
    const report = await window.OSMS.api.get(`/api/marks/report-card/${studentId}`);
    const { student, entries, summary } = report;

    const html = `
      <div>
        <div style="margin-bottom:14px;">
          <div style="font-size:17px;font-weight:700;">${escapeHtml(student.full_name)} (${escapeHtml(student.roll_no)})</div>
          <div style="font-size:13px;color:var(--text-muted);">${escapeHtml(student.class_name || 'Unassigned Class')}</div>
        </div>

        <div class="report-summary-strip">
          <div class="report-stat">
            <div class="label">Total Score</div>
            <div class="val">${summary.total_obtained} / ${summary.total_max}</div>
          </div>
          <div class="report-stat">
            <div class="label">Overall %</div>
            <div class="val">${summary.overall_percentage}%</div>
          </div>
          <div class="report-stat">
            <div class="label">Grade & GPA</div>
            <div class="val">${gradeBadge(summary.overall_grade)} <span style="font-size:13px;font-weight:500;">(${summary.overall_gpa})</span></div>
          </div>
          <div class="report-stat">
            <div class="label">Outcome</div>
            <div class="val" style="font-size:14px;">${escapeHtml(summary.overall_result)}</div>
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>Exam</th>
                <th>Score</th>
                <th>%</th>
                <th>Grade</th>
                <th>Result</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${
                entries.length === 0
                  ? '<tr><td colspan="7" class="empty-state">No marks recorded for this student yet.</td></tr>'
                  : entries
                      .map(
                        (e) => `
                        <tr>
                          <td><strong>${escapeHtml(e.subject_name)}</strong> (${escapeHtml(e.subject_code)})</td>
                          <td>${escapeHtml(e.exam_type)}</td>
                          <td>${e.marks_obtained} / ${e.max_marks}</td>
                          <td>${e.percentage}%</td>
                          <td>${gradeBadge(e.grade)}</td>
                          <td>${statusBadge(e.result_status)}</td>
                          <td>${escapeHtml(e.remarks || '—')}</td>
                        </tr>
                      `
                      )
                      .join('')
              }
            </tbody>
          </table>
        </div>

        <div class="form-actions no-print">
          <button type="button" class="btn btn-secondary" onclick="window.print()">Print Report Card</button>
          <button type="button" class="btn btn-primary" id="closeReportBtn">Close</button>
        </div>
      </div>
    `;

    app.openModal(`Student Report Card — ${student.full_name}`, html, true);
    document.getElementById('closeReportBtn').addEventListener('click', () => app.closeModal());
  },

  async renderStudentReportCard(container, app, escapeHtml, statusBadge, gradeBadge) {
    const student = app.getCurrentStudent();
    if (!student) {
      container.innerHTML = '<div class="card card-body empty-state">No student selected.</div>';
      return;
    }

    const report = await window.OSMS.api.get(`/api/marks/report-card/${student.id}`);
    const { entries, summary } = report;

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">My Report Card & Gradebook</h2>
          <p class="section-subtitle">${escapeHtml(student.full_name)} (${escapeHtml(student.roll_no)}) · ${escapeHtml(student.class_name || 'Unassigned')}</p>
        </div>
        <button class="btn btn-secondary no-print" onclick="window.print()">Print Report Card</button>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Total Marks</div>
          <div class="kpi-value">${summary.total_obtained} / ${summary.total_max}</div>
          <div class="kpi-meta">${summary.total_subjects} graded entries</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Overall Percentage</div>
          <div class="kpi-value">${summary.overall_percentage}%</div>
          <div class="kpi-meta">Auto-calculated across subjects</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Overall Grade & GPA</div>
          <div class="kpi-value">${gradeBadge(summary.overall_grade)}</div>
          <div class="kpi-meta">GPA: ${summary.overall_gpa} / 4.0</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Final Result</div>
          <div class="kpi-value" style="font-size:17px;margin-top:10px;">${escapeHtml(summary.overall_result)}</div>
          <div class="kpi-meta">${summary.passed_count} passed · ${summary.failed_count} failed</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Subject-Wise Marks Breakdown</h3>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Subject</th>
                <th>Exam Type</th>
                <th>Marks</th>
                <th>Percentage</th>
                <th>Grade</th>
                <th>Result</th>
                <th>Teacher Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${
                entries.length === 0
                  ? '<tr><td colspan="8" class="empty-state">No marks published yet.</td></tr>'
                  : entries
                      .map(
                        (e) => `
                        <tr>
                          <td><span class="badge badge-neutral">${escapeHtml(e.subject_code)}</span></td>
                          <td><strong>${escapeHtml(e.subject_name)}</strong></td>
                          <td>${escapeHtml(e.exam_type)}</td>
                          <td>${e.marks_obtained} / ${e.max_marks}</td>
                          <td>${e.percentage}%</td>
                          <td>${gradeBadge(e.grade)}</td>
                          <td>${statusBadge(e.result_status)}</td>
                          <td>${escapeHtml(e.remarks || '—')}</td>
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
  }
};
