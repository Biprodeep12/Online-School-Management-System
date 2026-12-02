window.OSMS = window.OSMS || {};

window.OSMS.utils = {
  escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  todayIso() {
    return new Date().toISOString().slice(0, 10);
  },

  statusBadge(status) {
    const map = {
      Active: 'badge-success',
      Inactive: 'badge-neutral',
      'On Leave': 'badge-warning',
      Present: 'badge-success',
      Absent: 'badge-danger',
      Late: 'badge-warning',
      Excused: 'badge-info',
      Pass: 'badge-success',
      Fail: 'badge-danger'
    };
    const cls = map[status] || 'badge-neutral';
    return `<span class="badge ${cls}">${window.OSMS.utils.escapeHtml(status)}</span>`;
  },

  gradeBadge(grade) {
    const safeGrade = window.OSMS.utils.escapeHtml(grade || 'N/A');
    if (grade === 'A+' || grade === 'A') return `<span class="badge badge-success">${safeGrade}</span>`;
    if (grade === 'B+' || grade === 'B') return `<span class="badge badge-primary">${safeGrade}</span>`;
    if (grade === 'C' || grade === 'D') return `<span class="badge badge-warning">${safeGrade}</span>`;
    if (grade === 'F') return `<span class="badge badge-danger">${safeGrade}</span>`;
    return `<span class="badge badge-neutral">${safeGrade}</span>`;
  }
};

window.OSMS.api = {
  async request(path, options = {}) {
    const config = {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    };
    if (config.body && typeof config.body !== 'string') {
      config.body = JSON.stringify(config.body);
    }

    const res = await fetch(path, config);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data;
  },

  get(path) {
    return this.request(path, { method: 'GET' });
  },
  post(path, body) {
    return this.request(path, { method: 'POST', body });
  },
  put(path, body) {
    return this.request(path, { method: 'PUT', body });
  },
  del(path) {
    return this.request(path, { method: 'DELETE' });
  }
};
