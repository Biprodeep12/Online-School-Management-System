window.OSMS = window.OSMS || {};
window.OSMS.views = window.OSMS.views || {};

window.OSMS.views.teachers = {
  subtab: 'assignments',

  async render(container, app) {
    const { escapeHtml, statusBadge } = window.OSMS.utils;
    const [teachers, subjects, assignments, classes] = await Promise.all([
      window.OSMS.api.get('/api/teachers'),
      window.OSMS.api.get('/api/subjects'),
      window.OSMS.api.get('/api/assignments'),
      window.OSMS.api.get('/api/classes')
    ]);

    container.innerHTML = `
      <div class="section-header">
        <div>
          <h2 class="section-title">Teacher & Subject Assignment</h2>
          <p class="section-subtitle">Manage faculty members, subjects, and class-subject-teacher schedules with full CRUD.</p>
        </div>
        <div class="btn-group">
          <button class="btn btn-secondary" id="addSubjectBtn">+ Add Subject</button>
          <button class="btn btn-secondary" id="addTeacherBtn">+ Add Teacher</button>
          <button class="btn btn-primary" id="addAssignmentBtn">+ Assign Teacher</button>
        </div>
      </div>

      <div class="subtabs">
        <button class="subtab ${this.subtab === 'assignments' ? 'active' : ''}" data-subtab="assignments">Class Assignments (${assignments.length})</button>
        <button class="subtab ${this.subtab === 'teachers' ? 'active' : ''}" data-subtab="teachers">Teachers (${teachers.length})</button>
        <button class="subtab ${this.subtab === 'subjects' ? 'active' : ''}" data-subtab="subjects">Subjects (${subjects.length})</button>
      </div>

      <div id="teacherModuleBody"></div>
    `;

    container.querySelectorAll('[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.subtab = btn.dataset.subtab;
        app.renderCurrentView();
      });
    });

    container.querySelector('#addTeacherBtn').addEventListener('click', () => this.openTeacherModal(null, app));
    container.querySelector('#addSubjectBtn').addEventListener('click', () => this.openSubjectModal(null, app));
    container.querySelector('#addAssignmentBtn').addEventListener('click', () =>
      this.openAssignmentModal(null, { teachers, subjects, classes }, app)
    );

    const body = container.querySelector('#teacherModuleBody');
    if (this.subtab === 'assignments') {
      this.renderAssignments(body, assignments, { teachers, subjects, classes }, app, escapeHtml);
    } else if (this.subtab === 'teachers') {
      this.renderTeachers(body, teachers, app, escapeHtml, statusBadge);
    } else {
      this.renderSubjects(body, subjects, app, escapeHtml);
    }
  },

  renderAssignments(body, assignments, refs, app, escapeHtml) {
    body.innerHTML = `
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Class</th>
                <th>Subject</th>
                <th>Assigned Teacher</th>
                <th>Schedule</th>
                <th>Academic Year</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                assignments.length === 0
                  ? '<tr><td colspan="6" class="empty-state">No teacher-subject assignments yet.</td></tr>'
                  : assignments
                      .map(
                        (a) => `
                        <tr>
                          <td><strong>${escapeHtml(a.class_name)}</strong></td>
                          <td>
                            <span class="badge badge-neutral">${escapeHtml(a.subject_code)}</span>
                            <span style="margin-left:6px;font-weight:600;">${escapeHtml(a.subject_name)}</span>
                          </td>
                          <td>
                            <div>${escapeHtml(a.teacher_name)}</div>
                            <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(a.teacher_code)} · ${escapeHtml(a.teacher_department)}</div>
                          </td>
                          <td>${escapeHtml(a.schedule)}</td>
                          <td>${escapeHtml(a.academic_year)}</td>
                          <td>
                            <div class="btn-group">
                              <button class="btn btn-secondary btn-sm" data-edit-assign="${a.id}">Edit</button>
                              <button class="btn btn-danger-soft btn-sm" data-del-assign="${a.id}">Remove</button>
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

    body.querySelectorAll('[data-edit-assign]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const assign = assignments.find((x) => x.id === Number(btn.dataset.editAssign));
        if (assign) this.openAssignmentModal(assign, refs, app);
      });
    });

    body.querySelectorAll('[data-del-assign]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const assign = assignments.find((x) => x.id === Number(btn.dataset.delAssign));
        if (!assign) return;
        app.confirmDelete(
          `Remove ${assign.teacher_name} from ${assign.subject_name} (${assign.class_name})?`,
          'The teacher and subject records will remain intact.',
          async () => {
            await window.OSMS.api.del(`/api/assignments/${assign.id}`);
            app.toast('Assignment removed', 'success');
            await app.renderCurrentView();
          }
        );
      });
    });
  },

  renderTeachers(body, teachers, app, escapeHtml, statusBadge) {
    body.innerHTML = `
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Faculty Name</th>
                <th>Department</th>
                <th>Qualification</th>
                <th>Assignments</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                teachers.length === 0
                  ? '<tr><td colspan="7" class="empty-state">No teachers found.</td></tr>'
                  : teachers
                      .map(
                        (t) => `
                        <tr>
                          <td><strong>${escapeHtml(t.employee_code)}</strong></td>
                          <td>
                            <div style="font-weight:600;">${escapeHtml(t.full_name)}</div>
                            <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(t.email || t.phone || '—')}</div>
                          </td>
                          <td><span class="badge badge-purple">${escapeHtml(t.department)}</span></td>
                          <td>${escapeHtml(t.qualification || '—')}</td>
                          <td>${t.assignment_count} classes</td>
                          <td>${statusBadge(t.status)}</td>
                          <td>
                            <div class="btn-group">
                              <button class="btn btn-secondary btn-sm" data-edit-teacher="${t.id}">Edit</button>
                              <button class="btn btn-danger-soft btn-sm" data-del-teacher="${t.id}">Delete</button>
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

    body.querySelectorAll('[data-edit-teacher]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = teachers.find((x) => x.id === Number(btn.dataset.editTeacher));
        if (t) this.openTeacherModal(t, app);
      });
    });

    body.querySelectorAll('[data-del-teacher]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = teachers.find((x) => x.id === Number(btn.dataset.delTeacher));
        if (!t) return;
        app.confirmDelete(
          `Delete teacher "${t.full_name}" (${t.employee_code})?`,
          'Any class-subject assignments linked to this teacher will also be removed.',
          async () => {
            await window.OSMS.api.del(`/api/teachers/${t.id}`);
            app.toast('Teacher deleted', 'success');
            await app.refreshActorsAndRender();
          }
        );
      });
    });
  },

  renderSubjects(body, subjects, app, escapeHtml) {
    body.innerHTML = `
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Subject Name</th>
                <th>Department</th>
                <th>Max / Pass Marks</th>
                <th>Classes Assigned</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              ${
                subjects.length === 0
                  ? '<tr><td colspan="6" class="empty-state">No subjects defined yet.</td></tr>'
                  : subjects
                      .map(
                        (s) => `
                        <tr>
                          <td><span class="badge badge-neutral">${escapeHtml(s.code)}</span></td>
                          <td><strong>${escapeHtml(s.name)}</strong></td>
                          <td>${escapeHtml(s.department)}</td>
                          <td>${s.max_marks} / ${s.pass_marks}</td>
                          <td>${s.assignment_count} classes</td>
                          <td>
                            <div class="btn-group">
                              <button class="btn btn-secondary btn-sm" data-edit-subject="${s.id}">Edit</button>
                              <button class="btn btn-danger-soft btn-sm" data-del-subject="${s.id}">Delete</button>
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

    body.querySelectorAll('[data-edit-subject]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = subjects.find((x) => x.id === Number(btn.dataset.editSubject));
        if (s) this.openSubjectModal(s, app);
      });
    });

    body.querySelectorAll('[data-del-subject]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const s = subjects.find((x) => x.id === Number(btn.dataset.delSubject));
        if (!s) return;
        app.confirmDelete(
          `Delete subject "${s.name}" (${s.code})?`,
          'Related assignments and gradebook marks for this subject will be deleted.',
          async () => {
            await window.OSMS.api.del(`/api/subjects/${s.id}`);
            app.toast('Subject deleted', 'success');
            await app.renderCurrentView();
          }
        );
      });
    });
  },

  openTeacherModal(teacher, app) {
    const { escapeHtml } = window.OSMS.utils;
    const isEdit = Boolean(teacher);

    const html = `
      <form id="teacherForm">
        <div class="form-grid">
          <div class="form-field">
            <label for="tcName">Full Name *</label>
            <input class="input" id="tcName" required value="${escapeHtml(teacher ? teacher.full_name : '')}" placeholder="e.g., Prof. Arjun Rao" />
          </div>
          <div class="form-field">
            <label for="tcCode">Employee Code (auto if blank)</label>
            <input class="input" id="tcCode" value="${escapeHtml(teacher ? teacher.employee_code : '')}" placeholder="e.g., TCH-106" />
          </div>
          <div class="form-field">
            <label for="tcDept">Department</label>
            <input class="input" id="tcDept" value="${escapeHtml(teacher ? teacher.department : 'Sciences')}" />
          </div>
          <div class="form-field">
            <label for="tcQual">Qualification</label>
            <input class="input" id="tcQual" value="${escapeHtml(teacher ? teacher.qualification : '')}" placeholder="e.g., M.Sc. Biology" />
          </div>
          <div class="form-field">
            <label for="tcEmail">Email</label>
            <input class="input" type="email" id="tcEmail" value="${escapeHtml(teacher ? teacher.email : '')}" />
          </div>
          <div class="form-field">
            <label for="tcPhone">Phone</label>
            <input class="input" id="tcPhone" value="${escapeHtml(teacher ? teacher.phone : '')}" />
          </div>
          <div class="form-field">
            <label for="tcStatus">Status</label>
            <select class="select" id="tcStatus">
              ${['Active', 'On Leave', 'Inactive']
                .map((st) => `<option value="${st}" ${teacher && teacher.status === st ? 'selected' : ''}>${st}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelTeacherBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Teacher' : 'Create Teacher'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? `Edit Teacher — ${teacher.employee_code}` : 'Add New Teacher', html);
    document.getElementById('cancelTeacherBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('teacherForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        full_name: document.getElementById('tcName').value,
        employee_code: document.getElementById('tcCode').value,
        department: document.getElementById('tcDept').value,
        qualification: document.getElementById('tcQual').value,
        email: document.getElementById('tcEmail').value,
        phone: document.getElementById('tcPhone').value,
        status: document.getElementById('tcStatus').value
      };
      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/teachers/${teacher.id}`, payload);
          app.toast('Teacher updated', 'success');
        } else {
          await window.OSMS.api.post('/api/teachers', payload);
          app.toast('Teacher added', 'success');
        }
        app.closeModal();
        this.subtab = 'teachers';
        await app.refreshActorsAndRender();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  },

  openSubjectModal(subject, app) {
    const { escapeHtml } = window.OSMS.utils;
    const isEdit = Boolean(subject);

    const html = `
      <form id="subjectForm">
        <div class="form-grid">
          <div class="form-field">
            <label for="subCode">Subject Code *</label>
            <input class="input" id="subCode" required value="${escapeHtml(subject ? subject.code : '')}" placeholder="e.g., BIO107" />
          </div>
          <div class="form-field">
            <label for="subName">Subject Name *</label>
            <input class="input" id="subName" required value="${escapeHtml(subject ? subject.name : '')}" placeholder="e.g., Biology" />
          </div>
          <div class="form-field">
            <label for="subDept">Department</label>
            <input class="input" id="subDept" value="${escapeHtml(subject ? subject.department : 'Sciences')}" />
          </div>
          <div class="form-field">
            <label for="subMax">Default Max Marks</label>
            <input class="input" type="number" min="1" id="subMax" value="${subject ? subject.max_marks : 100}" />
          </div>
          <div class="form-field">
            <label for="subPass">Default Pass Marks</label>
            <input class="input" type="number" min="1" id="subPass" value="${subject ? subject.pass_marks : 40}" />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelSubBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Subject' : 'Create Subject'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? `Edit Subject — ${subject.code}` : 'Add New Subject', html);
    document.getElementById('cancelSubBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('subjectForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        code: document.getElementById('subCode').value,
        name: document.getElementById('subName').value,
        department: document.getElementById('subDept').value,
        max_marks: Number(document.getElementById('subMax').value),
        pass_marks: Number(document.getElementById('subPass').value)
      };
      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/subjects/${subject.id}`, payload);
          app.toast('Subject updated', 'success');
        } else {
          await window.OSMS.api.post('/api/subjects', payload);
          app.toast('Subject created', 'success');
        }
        app.closeModal();
        this.subtab = 'subjects';
        await app.renderCurrentView();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  },

  openAssignmentModal(assignment, refs, app) {
    const { escapeHtml } = window.OSMS.utils;
    const isEdit = Boolean(assignment);

    const html = `
      <form id="assignmentForm">
        <div class="form-grid">
          <div class="form-field full">
            <label for="asClass">Class *</label>
            <select class="select" id="asClass" required>
              ${refs.classes
                .map(
                  (c) =>
                    `<option value="${c.id}" ${assignment && assignment.class_id === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="asSubject">Subject *</label>
            <select class="select" id="asSubject" required>
              ${refs.subjects
                .map(
                  (s) =>
                    `<option value="${s.id}" ${assignment && assignment.subject_id === s.id ? 'selected' : ''}>${escapeHtml(s.code)} — ${escapeHtml(s.name)}</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="asTeacher">Teacher *</label>
            <select class="select" id="asTeacher" required>
              ${refs.teachers
                .map(
                  (t) =>
                    `<option value="${t.id}" ${assignment && assignment.teacher_id === t.id ? 'selected' : ''}>${escapeHtml(t.full_name)} (${escapeHtml(t.department)})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="asSchedule">Schedule</label>
            <input class="input" id="asSchedule" value="${escapeHtml(assignment ? assignment.schedule : 'Mon / Wed / Fri · 10:00 AM')}" />
          </div>
          <div class="form-field">
            <label for="asYear">Academic Year</label>
            <input class="input" id="asYear" value="${escapeHtml(assignment ? assignment.academic_year : '2026-2027')}" />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="cancelAssignBtn">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Assignment' : 'Assign Teacher'}</button>
        </div>
      </form>
    `;

    app.openModal(isEdit ? 'Edit Teacher Assignment' : 'Assign Teacher to Class & Subject', html);
    document.getElementById('cancelAssignBtn').addEventListener('click', () => app.closeModal());
    document.getElementById('assignmentForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        class_id: Number(document.getElementById('asClass').value),
        subject_id: Number(document.getElementById('asSubject').value),
        teacher_id: Number(document.getElementById('asTeacher').value),
        schedule: document.getElementById('asSchedule').value,
        academic_year: document.getElementById('asYear').value
      };
      try {
        if (isEdit) {
          await window.OSMS.api.put(`/api/assignments/${assignment.id}`, payload);
          app.toast('Assignment updated', 'success');
        } else {
          await window.OSMS.api.post('/api/assignments', payload);
          app.toast('Teacher assigned to class', 'success');
        }
        app.closeModal();
        this.subtab = 'assignments';
        await app.renderCurrentView();
      } catch (err) {
        app.toast(err.message, 'error');
      }
    });
  }
};
