window.OSMS = window.OSMS || {};

window.OSMS.app = {
  state: {
    role: 'admin',
    module: 'overview',
    selectedTeacherId: null,
    selectedStudentId: null,
    teachers: [],
    students: [],
    attendanceFilters: {
      class_id: '',
      date: window.OSMS.utils.todayIso()
    },
    gradebookFilters: {
      class_id: '',
      subject_id: '',
      exam_type: ''
    }
  },

  ROLE_MODULES: {
    admin: [
      { id: 'overview', label: 'Overview' },
      { id: 'students', label: 'Students & Classes' },
      { id: 'teachers', label: 'Teachers & Subjects' },
      { id: 'attendance', label: 'Attendance Tracking' },
      { id: 'gradebook', label: 'Marks & Gradebook' }
    ],
    teacher: [
      { id: 'overview', label: 'Teacher Dashboard' },
      { id: 'students', label: 'My Class Students' },
      { id: 'attendance', label: 'Mark Attendance' },
      { id: 'gradebook', label: 'Marks & Gradebook' }
    ],
    student: [
      { id: 'overview', label: 'Student Dashboard' },
      { id: 'attendance', label: 'My Attendance' },
      { id: 'gradebook', label: 'My Report Card' }
    ]
  },

  async init() {
    this.bindGlobalEvents();
    await this.loadActors();
    this.renderShell();
    await this.renderCurrentView();
  },

  bindGlobalEvents() {
    document.querySelectorAll('.role-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchRole(btn.dataset.role));
    });

    document.getElementById('modalCloseBtn').addEventListener('click', () => this.closeModal());
    document.getElementById('modalBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') this.closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeModal();
    });

    document.getElementById('resetDemoBtn').addEventListener('click', () => {
      this.confirmDelete(
        'Restore initial demo dataset?',
        'This resets all classes, students, teachers, attendance, and marks back to the clean starter demo records.',
        async () => {
          await window.OSMS.api.post('/api/demo/reset', {});
          this.state.selectedTeacherId = null;
          this.state.selectedStudentId = null;
          this.state.attendanceFilters = { class_id: '', date: window.OSMS.utils.todayIso() };
          this.state.gradebookFilters = { class_id: '', subject_id: '', exam_type: '' };
          this.toast('Demo dataset restored', 'success');
          await this.refreshActorsAndRender();
        },
        'Reset Data'
      );
    });
  },

  async loadActors() {
    const [teachers, students] = await Promise.all([
      window.OSMS.api.get('/api/teachers'),
      window.OSMS.api.get('/api/students')
    ]);
    this.state.teachers = teachers;
    this.state.students = students;

    if (!this.state.selectedTeacherId || !teachers.some((t) => t.id === this.state.selectedTeacherId)) {
      this.state.selectedTeacherId = teachers[0] ? teachers[0].id : null;
    }
    if (!this.state.selectedStudentId || !students.some((s) => s.id === this.state.selectedStudentId)) {
      this.state.selectedStudentId = students[0] ? students[0].id : null;
    }
  },

  async refreshActorsAndRender() {
    await this.loadActors();
    this.renderShell();
    await this.renderCurrentView();
  },

  getCurrentTeacher() {
    return this.state.teachers.find((t) => t.id === Number(this.state.selectedTeacherId)) || null;
  },

  getCurrentStudent() {
    return this.state.students.find((s) => s.id === Number(this.state.selectedStudentId)) || null;
  },

  async switchRole(newRole) {
    if (!this.ROLE_MODULES[newRole]) return;
    this.state.role = newRole;
    const validModules = this.ROLE_MODULES[newRole].map((m) => m.id);
    if (!validModules.includes(this.state.module)) {
      this.state.module = validModules[0];
    }
    this.state.attendanceFilters.class_id = '';
    this.state.gradebookFilters.class_id = '';
    this.state.gradebookFilters.subject_id = '';
    this.renderShell();
    await this.renderCurrentView();
  },

  async switchModule(moduleId) {
    this.state.module = moduleId;
    this.renderShell();
    await this.renderCurrentView();
  },

  renderShell() {
    const { escapeHtml } = window.OSMS.utils;
    const { role, module } = this.state;

    // Update role tabs
    document.querySelectorAll('.role-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.role === role);
    });

    // Render module navigation tabs
    const nav = document.getElementById('moduleNav');
    const modules = this.ROLE_MODULES[role] || [];
    nav.innerHTML = modules
      .map(
        (m) =>
          `<button type="button" class="nav-tab ${m.id === module ? 'active' : ''}" data-module="${m.id}">${escapeHtml(m.label)}</button>`
      )
      .join('');
    nav.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.switchModule(btn.dataset.module));
    });

    // Actor selector for Teacher or Student demo switching
    const actorWrap = document.getElementById('actorSelectorContainer');
    if (role === 'teacher') {
      actorWrap.classList.remove('hidden');
      actorWrap.innerHTML = `
        <label for="activeTeacherSelect">Viewing as:</label>
        <select id="activeTeacherSelect">
          ${this.state.teachers
            .map(
              (t) =>
                `<option value="${t.id}" ${t.id === Number(this.state.selectedTeacherId) ? 'selected' : ''}>${escapeHtml(t.full_name)} (${escapeHtml(t.department)})</option>`
            )
            .join('')}
        </select>
      `;
      document.getElementById('activeTeacherSelect').addEventListener('change', (e) => {
        this.state.selectedTeacherId = Number(e.target.value);
        this.state.attendanceFilters.class_id = '';
        this.state.gradebookFilters.class_id = '';
        this.state.gradebookFilters.subject_id = '';
        this.renderShell();
        this.renderCurrentView();
      });
    } else if (role === 'student') {
      actorWrap.classList.remove('hidden');
      actorWrap.innerHTML = `
        <label for="activeStudentSelect">Viewing as:</label>
        <select id="activeStudentSelect">
          ${this.state.students
            .map(
              (s) =>
                `<option value="${s.id}" ${s.id === Number(this.state.selectedStudentId) ? 'selected' : ''}>${escapeHtml(s.full_name)} (${escapeHtml(s.roll_no)})</option>`
            )
            .join('')}
        </select>
      `;
      document.getElementById('activeStudentSelect').addEventListener('change', (e) => {
        this.state.selectedStudentId = Number(e.target.value);
        this.renderShell();
        this.renderCurrentView();
      });
    } else {
      actorWrap.classList.add('hidden');
      actorWrap.innerHTML = '';
    }

    // Context Banner
    const contextBar = document.getElementById('contextBar');
    if (role === 'admin') {
      contextBar.innerHTML = `
        <div class="context-pill role-admin">
          <div><strong>Admin Mode:</strong> Full school-wide CRUD across Students, Classes, Teachers, Subjects, Assignments, Attendance, and Gradebook.</div>
          <span class="badge badge-primary">SQLite Persistent Storage</span>
        </div>
      `;
    } else if (role === 'teacher') {
      const teacher = this.getCurrentTeacher();
      contextBar.innerHTML = `
        <div class="context-pill role-teacher">
          <div><strong>Teacher Mode:</strong> Scoped to <strong>${escapeHtml(teacher ? teacher.full_name : 'Faculty')}</strong> — mark attendance & manage grades for your assigned classes.</div>
          <span class="badge badge-purple">Faculty Portal</span>
        </div>
      `;
    } else {
      const student = this.getCurrentStudent();
      contextBar.innerHTML = `
        <div class="context-pill role-student">
          <div><strong>Student Mode:</strong> Viewing portal for <strong>${escapeHtml(student ? student.full_name : 'Student')}</strong> — view subjects, attendance rate, and auto-calculated report card.</div>
          <span class="badge badge-success">Student Portal</span>
        </div>
      `;
    }
  },

  async renderCurrentView() {
    const main = document.getElementById('mainContent');
    main.innerHTML = '<div class="loading-state">Loading module...</div>';
    try {
      const view = window.OSMS.views[this.state.module];
      if (!view) {
        main.innerHTML = '<div class="card card-body empty-state">Module not found.</div>';
        return;
      }
      await view.render(main, this);
    } catch (err) {
      console.error(err);
      main.innerHTML = `<div class="card card-body empty-state" style="color:var(--danger);">Error loading view: ${window.OSMS.utils.escapeHtml(err.message)}</div>`;
    }
  },

  openModal(title, bodyHtml, wide = false) {
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalCard').classList.toggle('wide', Boolean(wide));
    document.getElementById('modalBackdrop').classList.remove('hidden');
  },

  closeModal() {
    document.getElementById('modalBackdrop').classList.add('hidden');
    document.getElementById('modalBody').innerHTML = '';
  },

  confirmDelete(title, message, onConfirm, confirmLabel = 'Delete') {
    const { escapeHtml } = window.OSMS.utils;
    this.openModal(
      'Confirm Action',
      `
        <p style="margin-top:0;font-weight:600;font-size:15px;">${escapeHtml(title)}</p>
        <p style="color:var(--text-muted);margin-bottom:0;">${escapeHtml(message)}</p>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" id="confirmCancelBtn">Cancel</button>
          <button type="button" class="btn btn-danger" id="confirmOkBtn">${escapeHtml(confirmLabel)}</button>
        </div>
      `
    );
    document.getElementById('confirmCancelBtn').addEventListener('click', () => this.closeModal());
    document.getElementById('confirmOkBtn').addEventListener('click', async () => {
      try {
        await onConfirm();
        this.closeModal();
      } catch (err) {
        this.toast(err.message, 'error');
      }
    });
  },

  toast(message, type = 'info') {
    const stack = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
  }
};

document.addEventListener('DOMContentLoaded', () => {
  window.OSMS.app.init();
});
