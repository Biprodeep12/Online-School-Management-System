window.OSMS = window.OSMS || {};
window.OSMS.views = window.OSMS.views || {};

window.OSMS.views.students = {
  subtab: 'students',
  filters: { search: '', class_id: '', status: '' },

  async render(container, app) {
    const isAdmin = app.state.role === 'admin';
    const { escapeHtml, statusBadge } = window.OSMS.utils;

    const [classes, students] = await Promise.all([
      window.OSMS.api.get('/api/classes'),
      window.OSMS.api.get('/api/students')
    ]);

    // Teacher role sees only students in their assigned classes
    let visibleStudents = students;
    let teacherClassIds = null;
    if (app.state.role === 'teacher') {
      const teacher = app.getCurrentTeacher();
      if (teacher) {
        const assignments = await window.OSMS.api.get(`/api/assignments?teacher_id=${teacher.id}`);
        teacherClassIds = new Set(assignments.map((a) => a.class_id));
        visibleStudents = students.filter((s) => teacherClassIds.has(s.class_id));
      } else {
        visibleStudents = [];
      }
    }

    const filteredStudents = visibleStudents.filter((s) => {
      if (this.filters.class_id && String(s.class_id) !== String(this.filters.class_id)) return false;
      if (this.filters.status && s.status !== this.filters.status) return false;
      if (this.filters.search.trim()) {
        const q = this.filters.search.trim().toLowerCase();
        const hay = `${s.full_name} ${s.roll_no} ${s.email} ${s.class_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">${isAdmin ? 'Student & Class Management' : 'My Class Roster'}</h2>
          <p class="section-subtitle">${
            isAdmin
              ? 'Create, update, delete student profiles and assign students to classes.'
              : 'Students currently enrolled in your assigned classes.'
          }</p>
        </div>
        ${
          isAdmin
            ? `<div class="btn-group">
                <button class="btn btn-secondary" id="addClassBtn">+ Add Class</button>
                <button class="btn btn-primary" id="addStudentBtn">+ Add Student</button>
              </div>`
            : ''
        }
      </div>

      ${
        isAdmin
          ? `<div class="subtabs">
              <button class="subtab ${this.subtab === 'students' ? 'active' : ''}" data-subtab="students">Students (${students.length})</button>
              <button class="subtab ${this.subtab === 'classes' ? 'active' : ''}" data-subtab="classes">Classes & Sections (${classes.length})</button>
            </div>`
          : ''
      }

      ${
        this.subtab === 'classes' && isAdmin
          ? this.renderClassesTable(classes, escapeHtml)
          : this.renderStudentsTable(filteredStudents, classes, isAdmin, escapeHtml, statusBadge, teacherClassIds)
      }
    `;

    // Bind events
    container.querySelectorAll('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.subtab = btn.dataset.subtab;
        app.renderCurrentView();
      });
    });

    const addStudentBtn = container.querySelector('#addStudentBtn');
    if (addStudentBtn) {
      addStudentBtn.addEventListener('click', () => this.openStudentModal(null, classes, app));
    }

    const addClassBtn = container.querySelector('#addClassBtn');
    if (addClassBtn) {
      addClassBtn.addEventListener('click', () => this.openClassModal(null, app));
    }

    if (this.subtab === 'classes' && isAdmin) {
      container.querySelectorAll('[data-edit-class]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cls = classes.find((c) => c.id === Number(btn.dataset.editClass));
          if (cls) this.openClassModal(cls, app);
        });
      });
      container.querySelectorAll('[data-del-class]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cls = classes.find((c) => c.id === Number(btn.dataset.delClass));
          if (!cls) return;
          app.confirmDelete(
            `Delete class "${cls.name}"?`,
            'Students in this class will become unassigned (their profiles remain intact).',
            async () => {
              await window.OSMS.api.del(`/api/classes/${cls.id}`);
              app.toast('Class deleted', 'success');
              await app.refreshActorsAndRender();
            }
          );
        });
      });
      return;
    }

    const searchInput = container.querySelector('#studentSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.filters.search = e.target.value;
        this.updateFilteredRows(container, visibleStudents, isAdmin, escapeHtml, statusBadge);
      });
    }

    const classFilter = container.querySelector('#studentClassFilter');
    if (classFilter) {
      classFilter.addEventListener('change', (e) => {
        this.filters.class_id = e.target.value;
        app.renderCurrentView();
      });
    }

    const statusFilter = container.querySelector('#studentStatusFilter');
    if (statusFilter) {
      statusFilter.addEventListener('change', (e) => {
        this.filters.status = e.target.value;
        app.renderCurrentView();
      });
    }

    this.bindStudentRowActions(container, students, classes, app);
  },

  updateFilteredRows(container, visibleStudents, isAdmin, escapeHtml, statusBadge) {
    const filtered = visibleStudents.filter((s) => {
      if (this.filters.class_id && String(s.class_id) !== String(this.filters.class_id)) return false;
      if (this.filters.status && s.status !== this.filters.status) return false;
      if (this.filters.search.trim()) {
        const q = this.filters.search.trim().toLowerCase();
        const hay = `${s.full_name} ${s.roll_no} ${s.email} ${s.class_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const tbody = container.querySelector('#studentsTbody');
    if (tbody) {
      tbody.innerHTML = this.buildStudentRowsHtml(filtered, isAdmin, escapeHtml, statusBadge);
      this.bindStudentRowActions(container, visibleStudents, null, window.OSMS.app);
    }
  },

  buildStudentRowsHtml(rows, isAdmin, escapeHtml, statusBadge) {
    if (rows.length === 0) {
      return `<tr><td colspan="${isAdmin ? 7 : 6}" class="empty-state">No students match the current filters.</td></tr>`;
    }
    return rows
      .map((s) => {
        const attRate =
          s.total_attendance_days > 0
            ? `${Math.round((s.present_days / s.total_attendance_days) * 100)}%`
            : '—';
        return `
          <tr>
            <td><strong>${escapeHtml(s.roll_no)}</strong></td>
            <td>
              <div style="font-weight:600;">${escapeHtml(s.full_name)}</div>
              <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(s.email || s.phone || 'No contact')}</div>
            </td>
            <td>${s.class_name ? `<span class="badge badge-primary">${escapeHtml(s.class_name)}</span>` : '<span class="badge badge-neutral">Unassigned</span>'}</td>
            <td>${escapeHtml(s.guardian_name || '—')}</td>
            <td>${attRate} · Avg ${s.avg_percentage !== null && s.avg_percentage !== undefined ? `${s.avg_percentage}%` : '—'}</td>
            <td>${statusBadge(s.status)}</td>
            <td>
              <div class="btn-group">
                <button class="btn btn-secondary btn-sm" data-view-report="${s.id}">Report Card</button>
                ${
                  isAdmin
                    ? `<button class="btn btn-secondary btn-sm" data-edit-student="${s.id}">Edit</button>
                       <button class="btn btn-danger-soft btn-sm" data-del-student="${s.id}">Delete</button>`
                    : ''
                }
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  bindStudentRowActions(container, students, classes, app) {
    container.querySelectorAll('[data-view-report]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.OSMS.views.gradebook.openReportCardModal(Number(btn.dataset.viewReport), app);
      });
    });
    container.querySelectorAll('[data-edit-student]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const student = students.find((s) => s.id === Number(btn.dataset.editStudent));
        const clsList = classes || (await window.OSMS.api.get('/api/classes'));
        if (student) this.openStudentModal(student, clsList, app);
      });
    });
    container.querySelectorAll('[data-del-student]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const student = students.find((s) => s.id === Number(btn.dataset.delStudent));
        if (!student) return;
        app.confirmDelete(
          `Delete student "${student.full_name}" (${student.roll_no})?`,
          'This will also delete their attendance and gradebook records.',
          async () => {
            await window.OSMS.api.del(`/api/students/${student.id}`);
            app.toast('Student deleted', 'success');
            await app.refreshActorsAndRender();
          }
        );
      });
    });
  },

  renderStudentsTable(filteredStudents, classes, isAdmin, escapeHtml, statusBadge, teacherClassIds) {
    const classOptions = classes
      .filter((c) => !teacherClassIds || teacherClassIds.has(c.id))
      .map(
        (c) =>
          `<option value="${c.id}" ${String(this.filters.class_id) === String(c.id) ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
      )
      .join('');

    return `
      <div class="card">
        <div class="card-body" style="padding-bottom:8px;">
          <div class="toolbar">
            <input type="text" class="input input-search" id="studentSearchInput" placeholder="Search by name, roll no, email..." value="${escapeHtml(this.filters.search)}" />
            <select class="select" id="studentClassFilter">
              <option value="">All Classes</option>
              ${classOptions}
            </select>
            <select class="select" id="studentStatusFilter">
              <option value="">All Statuses</option>
              <option value="Active" ${this.filters.status === 'Active' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${this.filters.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Roll No</th>
                <th>Student</th>
                <th>Assigned Class</th>
                <th>Guardian</th>
                <th>Performance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="studentsTbody">
              ${this.buildStudentRowsHtml(filteredStudents, isAdmin, escapeHtml, statusBadge)}
            </tbody>
          </table>
        </div>
      </div>
    `;
  },

  renderClassesTable(classes, escapeHtml) {
    return `
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Class Name</th>
                <th>Section</th>
                <th>Room</th>
                <th>Enrolled / Capacity</th>
                <th>Subjects Assigned</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                classes.length === 0
                  ? '<tr><td colspan="6" class="empty-state">No classes created yet.</td></tr>'
                  : classes
                      .map(
                        (c) => `
                        <tr>
                          <td><strong>${escapeHtml(c.name)}</strong></td>
                          <td>${escapeHtml(c.section)}</td>
                          <td>${escapeHtml(c.room_number || '—')}</td>
                          <td>${c.student_count} / ${c.capacity}</td>
                          <td><span class="badge badge-primary">${c.assignment_count} subjects</span></td>
                          <td>
                            <div class="btn-group">
                              <button class="btn btn-secondary btn-sm" data-edit-class="${c.id}">Edit</button>
                              <button class="btn btn-danger-soft btn-sm" data-del-class="${c.id}">Delete</button>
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
  },

  openStudentModal(student, classes, app) {
    const { escapeHtml } = window.OSMS.utils;
    const isEdit = Boolean(student);

    const html = `
      <form id="studentForm">
        <div class="form-grid">
          <div class="form-field">
            <label for="stFullName">Full Name *</label>
            <input class="input" id="stFullName" required value="${escapeHtml(student ? student.full_name : '')}" placeholder="e.g., Riya Deshmukh" />
          </div>
          <div class="form-field">
            <label for="stRollNo">Roll Number (auto if blank)</label>
            <input class="input" id="stRollNo" value="${escapeHtml(student ? student.roll_no : '')}" placeholder="e.g., OSMS-1011" />
          </div>
          <div class="form-field">
            <label for="stClassId">Assigned Class</label>
            <select class="select" id="stClassId">
              <option value="">-- Unassigned --</option>
              ${classes
                .map(
                  (c) =>
                    `<option value="${c.id}" ${student && student.class_id === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="stStatus">Status</label>
            <select class="select" id="stStatus">
              <option value="Active" ${!student || student.status === 'Active' ? 'selected' : ''}>Active</option>
              <option value="Inactive" ${student && student.status === 'Inactive' ? 'selected' : ''}>Inactive</option>
            </select>
          </div>
          <div class="form-field">
            <label for="stEmail">Email</label>
            <input class="input" type="email" id="stEmail" value="${escapeHtml(student ? student.email : '')}" placeholder="student@osms.edu" />
          </div>
          <div class="form-field">
            <label for="stPhone">Phone</label>
            <input class="input" id="stPhone" value="${escapeHtml(student ? student.phone : '')}" placeholder="+91-99001-00000" />
          </div>
          <div class="form-field">
            <label for="stGender">Gender</label>
            <select class="select" id="stGender">
              ${['Female', 'Male', 'Other']
                .map((g) => `<option value="${g}" ${student && student.gender === g ? 'selected' : ''}>${g}</option>`)
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="stDob">Date of Birth</label>
            <input class="input" type="date" id="stDob" value="${escapeHtml(student ? student.dob : '')}" />
          </div>
          <div class="form-field">
            <label for="stGuardianName">Guardian Name</label>
            <input class="input" id="stGuardianName" value="${escapeHtml(student ? student.guardian_name : '')}" />
          </div>
          <div class="form-field">
            <label for="stGuardianPhone">Guardian Phone</label>
            <input class="input" id="stGuardianPhone" value="${escapeHtml(student ? student.guardian_phone : '')}" />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelModalBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Student'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? `Edit Student — ${student.roll_no}` : 'Add New Student', html);
    document.getElementById('cancelModalBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('studentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        full_name: document.getElementById('stFullName').value,
        roll_no: document.getElementById('stRollNo').value,
        class_id: document.getElementById('stClassId').value || null,
        status: document.getElementById('stStatus').value,
        email: document.getElementById('stEmail').value,
        phone: document.getElementById('stPhone').value,
        gender: document.getElementById('stGender').value,
        dob: document.getElementById('stDob').value,
        guardian_name: document.getElementById('stGuardianName').value,
        guardian_phone: document.getElementById('stGuardianPhone').value
      };

      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/students/${student.id}`, payload);
          app.toast('Student updated successfully', 'success');
        } else {
          await window.OSMS.api.post('/api/students', payload);
          app.toast('Student created successfully', 'success');
        }
        app.closeModal();
        await app.refreshActorsAndRender();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  },

  openClassModal(cls, app) {
    const { escapeHtml } = window.OSMS.utils;
    const isEdit = Boolean(cls);

    const html = `
      <form id="classForm">
        <div class="form-grid">
          <div class="form-field full">
            <label for="clsName">Class Name *</label>
            <input class="input" id="clsName" required value="${escapeHtml(cls ? cls.name : '')}" placeholder="e.g., Grade 12 - Computer Science" />
          </div>
          <div class="form-field">
            <label for="clsSection">Section</label>
            <input class="input" id="clsSection" value="${escapeHtml(cls ? cls.section : 'A')}" />
          </div>
          <div class="form-field">
            <label for="clsRoom">Room Number</label>
            <input class="input" id="clsRoom" value="${escapeHtml(cls ? cls.room_number : '')}" placeholder="e.g., Room 304" />
          </div>
          <div class="form-field">
            <label for="clsCapacity">Capacity</label>
            <input class="input" type="number" min="1" max="200" id="clsCapacity" value="${cls ? cls.capacity : 40}" />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelClassBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Class' : 'Create Class'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? 'Edit Class' : 'Add New Class', html);
    document.getElementById('cancelClassBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('classForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        name: document.getElementById('clsName').value,
        section: document.getElementById('clsSection').value,
        room_number: document.getElementById('clsRoom').value,
        capacity: Number(document.getElementById('clsCapacity').value)
      };
      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/classes/${cls.id}`, payload);
          app.toast('Class updated', 'success');
        } else {
          await window.OSMS.api.post('/api/classes', payload);
          app.toast('Class created', 'success');
        }
        app.closeModal();
        this.subtab = 'classes';
        await app.refreshActorsAndRender();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  }
};
