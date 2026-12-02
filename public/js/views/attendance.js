window.OSMS = window.OSMS || {};
window.OSMS.views = window.OSMS.views || {};

window.OSMS.views.attendance = {
  subtab: 'mark',

  async render(container, app) {
    const { role, attendanceFilters } = app.state;
    const { escapeHtml, statusBadge, todayIso } = window.OSMS.utils;

    if (role === 'student') {
      await this.renderStudentView(container, app, escapeHtml, statusBadge);
      return;
    }

    const [classes, students] = await Promise.all([
      window.OSMS.api.get('/api/classes'),
      window.OSMS.api.get('/api/students')
    ]);

    let allowedClasses = classes;
    let markedByDefault = 'Admin';

    if (role === 'teacher') {
      const teacher = app.getCurrentTeacher();
      if (teacher) {
        markedByDefault = teacher.full_name;
        const assignments = await window.OSMS.api.get(`/api/assignments?teacher_id=${teacher.id}`);
        const classIds = new Set(assignments.map((a) => a.class_id));
        allowedClasses = classes.filter((c) => classIds.has(c.id));
      } else {
        allowedClasses = [];
      }
    }

    if (!attendanceFilters.date) {
      attendanceFilters.date = todayIso();
    }
    if (!attendanceFilters.class_id && allowedClasses.length > 0) {
      attendanceFilters.class_id = String(allowedClasses[0].id);
    }
    if (
      attendanceFilters.class_id &&
      allowedClasses.length > 0 &&
      !allowedClasses.some((c) => String(c.id) === String(attendanceFilters.class_id))
    ) {
      attendanceFilters.class_id = String(allowedClasses[0].id);
    }

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Attendance Tracking</h2>
          <p class="section-subtitle">Mark daily class attendance and manage attendance history records (full CRUD).</p>
        </div>
        <div class="btn-group">
          <button class="btn btn-secondary" id="addSingleAttBtn">+ Log Single Record</button>
        </div>
      </div>

      <div class="subtabs">
        <button class="subtab ${this.subtab === 'mark' ? 'active' : ''}" data-subtab="mark">Daily Roll Call</button>
        <button class="subtab ${this.subtab === 'history' ? 'active' : ''}" data-subtab="history">Attendance History & Edit</button>
      </div>

      <div id="attendanceBody"></div>
    `;

    container.querySelectorAll('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.subtab = btn.dataset.subtab;
        app.renderCurrentView();
      });
    });

    container.querySelector('#addSingleAttBtn').addEventListener('click', () => {
      this.openAttendanceModal(null, students, markedByDefault, app);
    });

    const body = container.querySelector('#attendanceBody');
    if (this.subtab === 'mark') {
      await this.renderDailyRoster(body, allowedClasses, attendanceFilters, markedByDefault, app, escapeHtml, statusBadge);
    } else {
      await this.renderHistoryLog(body, allowedClasses, students, attendanceFilters, markedByDefault, app, escapeHtml, statusBadge);
    }
  },

  async renderDailyRoster(body, classes, filters, markedByDefault, app, escapeHtml) {
    if (classes.length === 0) {
      body.innerHTML = '<div class="card card-body empty-state">No classes available for attendance marking.</div>';
      return;
    }

    const sheet = await window.OSMS.api.get(
      `/api/attendance/sheet?class_id=${encodeURIComponent(filters.class_id)}&date=${encodeURIComponent(filters.date)}`
    );

    const rosterState = sheet.roster.map((row) => ({
      student_id: row.student_id,
      roll_no: row.roll_no,
      student_name: row.student_name,
      status: row.status || 'Present',
      remarks: row.remarks || '',
      already_marked: Boolean(row.attendance_id)
    }));

    body.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="toolbar" style="margin-bottom:0;">
            <label style="font-size:12.5px;font-weight:600;color:var(--text-muted);">Class:</label>
            <select class="select" id="attSheetClass">
              ${classes
                .map(
                  (c) =>
                    `<option value="${c.id}" ${String(filters.class_id) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                )
                .join('')}
            </select>
            <label style="font-size:12.5px;font-weight:600;color:var(--text-muted);">Date:</label>
            <input type="date" class="input" id="attSheetDate" value="${escapeHtml(filters.date)}" />
          </div>
          <div class="btn-group">
            <button type="button" class="btn btn-secondary btn-sm" id="markAllPresentBtn">Mark All Present</button>
            <button type="button" class="btn btn-primary" id="saveDailyAttBtn">Save Attendance</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Roll No</th>
                <th>Student</th>
                <th>Status</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${
                rosterState.length === 0
                  ? '<tr><td colspan="4" class="empty-state">No active students enrolled in this class.</td></tr>'
                  : rosterState
                      .map(
                        (r, idx) => `
                        <tr>
                          <td><strong>${escapeHtml(r.roll_no)}</strong></td>
                          <td>
                            <span style="font-weight:600;">${escapeHtml(r.student_name)}</span>
                            ${r.already_marked ? '<span class="badge badge-neutral" style="margin-left:6px;">Saved</span>' : ''}
                          </td>
                          <td>
                            <div class="status-pills" data-row-idx="${idx}">
                              ${['Present', 'Absent', 'Late', 'Excused']
                                .map(
                                  (st) =>
                                    `<button type="button" class="status-pill-btn ${r.status === st ? 'active' : ''}" data-status="${st}">${st}</button>`
                                )
                                .join('')}
                            </div>
                          </td>
                          <td>
                            <input type="text" class="input" data-remark-idx="${idx}" value="${escapeHtml(r.remarks)}" placeholder="Optional note..." style="width:100%;min-width:160px;" />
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

    body.querySelector('#attSheetClass').addEventListener('change', (e) => {
      filters.class_id = e.target.value;
      app.renderCurrentView();
    });

    body.querySelector('#attSheetDate').addEventListener('change', (e) => {
      filters.date = e.target.value;
      app.renderCurrentView();
    });

    body.querySelectorAll('.status-pills').forEach((group) => {
      const idx = Number(group.dataset.rowIdx);
      group.querySelectorAll('.status-pill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          rosterState[idx].status = btn.dataset.status;
          group.querySelectorAll('.status-pill-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
        });
      });
    });

    body.querySelectorAll('[data-remark-idx]').forEach((input) => {
      const idx = Number(input.dataset.remarkIdx);
      input.addEventListener('input', (e) => {
        rosterState[idx].remarks = e.target.value;
      });
    });

    const markAllBtn = body.querySelector('#markAllPresentBtn');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', () => {
        rosterState.forEach((r, idx) => {
          r.status = 'Present';
          const group = body.querySelector(`.status-pills[data-row-idx="${idx}"]`);
          if (group) {
            group.querySelectorAll('.status-pill-btn').forEach((b) => {
              b.classList.toggle('active', b.dataset.status === 'Present');
            });
          }
        });
      });
    }

    const saveBtn = body.querySelector('#saveDailyAttBtn');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        if (rosterState.length === 0) {
          app.toast('No students in this class to save.', 'error');
          return;
        }
        try {
          await window.OSMS.api.post('/api/attendance/bulk', {
            class_id: Number(filters.class_id),
            date: filters.date,
            marked_by: markedByDefault,
            records: rosterState.map((r) => ({
              student_id: r.student_id,
              status: r.status,
              remarks: r.remarks
            }))
          });
          app.toast(`Saved attendance for ${rosterState.length} students`, 'success');
          await app.renderCurrentView();
        } catch (err) {
          app.toast(err.message, 'error');
        }
      });
    }
  },

  async renderHistoryLog(body, classes, students, filters, markedByDefault, app, escapeHtml, statusBadge) {
    const query = new URLSearchParams();
    if (filters.historyClassId) query.set('class_id', filters.historyClassId);
    if (filters.historyDate) query.set('date', filters.historyDate);
    if (filters.historyStatus) query.set('status', filters.historyStatus);

    const records = await window.OSMS.api.get(`/api/attendance?${query.toString()}`);

    const visibleClassIds = new Set(classes.map((c) => c.id));
    const visibleRecords = app.state.role === 'teacher' ? records.filter((r) => visibleClassIds.has(r.class_id)) : records;

    body.innerHTML = `
      <div class="card">
        <div class="card-body" style="padding-bottom:8px;">
          <div class="toolbar">
            <select class="select" id="histClassFilter">
              <option value="">All Classes</option>
              ${classes
                .map(
                  (c) =>
                    `<option value="${c.id}" ${String(filters.historyClassId || '') === String(c.id) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                )
                .join('')}
            </select>
            <input type="date" class="input" id="histDateFilter" value="${escapeHtml(filters.historyDate || '')}" />
            <select class="select" id="histStatusFilter">
              <option value="">All Statuses</option>
              ${['Present', 'Absent', 'Late', 'Excused']
                .map((st) => `<option value="${st}" ${filters.historyStatus === st ? 'selected' : ''}>${st}</option>`)
                .join('')}
            </select>
            <button class="btn btn-ghost btn-sm" id="clearHistFiltersBtn">Clear Filters</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Roll No</th>
                <th>Student</th>
                <th>Class</th>
                <th>Status</th>
                <th>Remarks</th>
                <th>Marked By</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                visibleRecords.length === 0
                  ? '<tr><td colspan="8" class="empty-state">No attendance records match the selected filters.</td></tr>'
                  : visibleRecords
                      .map(
                        (r) => `
                        <tr>
                          <td><strong>${escapeHtml(r.date)}</strong></td>
                          <td>${escapeHtml(r.roll_no)}</td>
                          <td>${escapeHtml(r.student_name)}</td>
                          <td>${escapeHtml(r.class_name || '—')}</td>
                          <td>${statusBadge(r.status)}</td>
                          <td>${escapeHtml(r.remarks || '—')}</td>
                          <td>${escapeHtml(r.marked_by)}</td>
                          <td>
                            <div class="btn-group">
                              <button class="btn btn-secondary btn-sm" data-edit-att="${r.id}">Edit</button>
                              <button class="btn btn-danger-soft btn-sm" data-del-att="${r.id}">Delete</button>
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

    body.querySelector('#histClassFilter').addEventListener('change', (e) => {
      filters.historyClassId = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#histDateFilter').addEventListener('change', (e) => {
      filters.historyDate = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#histStatusFilter').addEventListener('change', (e) => {
      filters.historyStatus = e.target.value;
      app.renderCurrentView();
    });
    body.querySelector('#clearHistFiltersBtn').addEventListener('click', () => {
      filters.historyClassId = '';
      filters.historyDate = '';
      filters.historyStatus = '';
      app.renderCurrentView();
    });

    body.querySelectorAll('[data-edit-att]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = visibleRecords.find((x) => x.id === Number(btn.dataset.editAtt));
        if (rec) this.openAttendanceModal(rec, students, markedByDefault, app);
      });
    });

    body.querySelectorAll('[data-del-att]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = visibleRecords.find((x) => x.id === Number(btn.dataset.delAtt));
        if (!rec) return;
        app.confirmDelete(
          `Delete attendance record for ${rec.student_name} on ${rec.date}?`,
          'This attendance entry will be permanently removed.',
          async () => {
            await window.OSMS.api.del(`/api/attendance/${rec.id}`);
            app.toast('Attendance record deleted', 'success');
            await app.renderCurrentView();
          }
        );
      });
    });
  },

  openAttendanceModal(record, students, markedByDefault, app) {
    const { escapeHtml, todayIso } = window.OSMS.utils;
    const isEdit = Boolean(record);

    const html = `
      <form id="attModalForm">
        <div class="form-grid">
          <div class="form-field full">
            <label for="attStudent">Student *</label>
            <select class="select" id="attStudent" ${isEdit ? 'disabled' : ''} required>
              ${students
                .map(
                  (s) =>
                    `<option value="${s.id}" ${record && record.student_id === s.id ? 'selected' : ''}>${escapeHtml(s.roll_no)} — ${escapeHtml(s.full_name)} (${escapeHtml(s.class_name || 'Unassigned')})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="attDate">Date *</label>
            <input type="date" class="input" id="attDate" required value="${escapeHtml(record ? record.date : todayIso())}" />
          </div>
          <div class="form-field">
            <label for="attStatus">Status *</label>
            <select class="select" id="attStatus" required>
              ${['Present', 'Absent', 'Late', 'Excused']
                .map((st) => `<option value="${st}" ${record && record.status === st ? 'selected' : ''}>${st}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-field full">
            <label for="attRemarks">Remarks</label>
            <input type="text" class="input" id="attRemarks" value="${escapeHtml(record ? record.remarks : '')}" placeholder="Optional reason or note" />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelAttModalBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Update Record' : 'Save Attendance'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? 'Edit Attendance Record' : 'Log Attendance Record', html);
    document.getElementById('cancelAttModalBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('attModalForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/attendance/${record.id}`, {
            date: document.getElementById('attDate').value,
            status: document.getElementById('attStatus').value,
            remarks: document.getElementById('attRemarks').value,
            marked_by: markedByDefault
          });
          app.toast('Attendance updated', 'success');
        } else {
          await window.OSMS.api.post('/api/attendance', {
            student_id: Number(document.getElementById('attStudent').value),
            date: document.getElementById('attDate').value,
            status: document.getElementById('attStatus').value,
            remarks: document.getElementById('attRemarks').value,
            marked_by: markedByDefault
          });
          app.toast('Attendance saved', 'success');
        }
        app.closeModal();
        await app.renderCurrentView();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  },

  async renderStudentView(container, app, escapeHtml, statusBadge) {
    const student = app.getCurrentStudent();
    if (!student) {
      container.innerHTML = '<div class="card card-body empty-state">No student selected.</div>';
      return;
    }

    const records = await window.OSMS.api.get(`/api/attendance?student_id=${student.id}`);
    const total = records.length;
    const present = records.filter((r) => r.status === 'Present').length;
    const late = records.filter((r) => r.status === 'Late').length;
    const absent = records.filter((r) => r.status === 'Absent').length;
    const excused = records.filter((r) => r.status === 'Excused').length;
    const rate = total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 0;

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">My Attendance Record</h2>
          <p class="section-subtitle">${escapeHtml(student.full_name)} (${escapeHtml(student.roll_no)}) · ${escapeHtml(student.class_name || 'Unassigned')}</p>
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-label">Attendance Percentage</div>
          <div class="kpi-value">${rate}%</div>
          <div class="kpi-meta">${total} total marked days</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Present / Late</div>
          <div class="kpi-value">${present + late}</div>
          <div class="kpi-meta">${present} on-time · ${late} late</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Absent / Excused</div>
          <div class="kpi-value">${absent + excused}</div>
          <div class="kpi-meta">${absent} unexcused · ${excused} excused</div>
        </div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Status</th>
                <th>Remarks</th>
                <th>Marked By</th>
              </tr>
            </thead>
            <tbody>
              ${
                records.length === 0
                  ? '<tr><td colspan="4" class="empty-state">No attendance records logged yet.</td></tr>'
                  : records
                      .map(
                        (r) => `
                        <tr>
                          <td><strong>${escapeHtml(r.date)}</strong></td>
                          <td>${statusBadge(r.status)}</td>
                          <td>${escapeHtml(r.remarks || '—')}</td>
                          <td>${escapeHtml(r.marked_by)}</td>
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
