const express = require('express');
const { queryAll, queryOne, execute } = require('../db');

const router = express.Router();

function generateEmployeeCode() {
  const row = queryOne('SELECT MAX(id) AS max_id FROM teachers');
  const nextNum = 101 + ((row && row.max_id) ? Number(row.max_id) : 0);
  return `TCH-${nextNum}`;
}

router.get('/', (req, res) => {
  const { search, department, status } = req.query;
  const conditions = [];
  const params = [];

  if (department) {
    conditions.push('t.department = ?');
    params.push(department);
  }
  if (status) {
    conditions.push('t.status = ?');
    params.push(status);
  }
  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    conditions.push('(t.full_name LIKE ? OR t.employee_code LIKE ? OR t.department LIKE ? OR t.email LIKE ?)');
    params.push(term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = queryAll(
    `SELECT
      t.*,
      (SELECT COUNT(*) FROM assignments a WHERE a.teacher_id = t.id) AS assignment_count
    FROM teachers t
    ${whereClause}
    ORDER BY t.id DESC`,
    params
  );
  res.json(rows);
});

router.post('/', (req, res, next) => {
  try {
    const {
      employee_code,
      full_name,
      email = '',
      phone = '',
      department = 'General',
      qualification = '',
      status = 'Active',
      joined_date
    } = req.body;

    if (!full_name || !String(full_name).trim()) {
      return res.status(400).json({ error: 'Teacher full name is required' });
    }

    const code = employee_code && String(employee_code).trim() ? String(employee_code).trim() : generateEmployeeCode();
    const joinDate = joined_date || new Date().toISOString().slice(0, 10);

    const result = execute(
      `INSERT INTO teachers (employee_code, full_name, email, phone, department, qualification, status, joined_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        String(full_name).trim(),
        String(email).trim(),
        String(phone).trim(),
        String(department).trim() || 'General',
        String(qualification).trim(),
        ['Active', 'On Leave', 'Inactive'].includes(status) ? status : 'Active',
        joinDate
      ]
    );
    const created = queryOne('SELECT * FROM teachers WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM teachers WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Teacher not found' });
    }

    const {
      employee_code = existing.employee_code,
      full_name = existing.full_name,
      email = existing.email,
      phone = existing.phone,
      department = existing.department,
      qualification = existing.qualification,
      status = existing.status,
      joined_date = existing.joined_date
    } = req.body;

    if (!String(full_name).trim()) {
      return res.status(400).json({ error: 'Teacher full name is required' });
    }

    execute(
      `UPDATE teachers
       SET employee_code = ?, full_name = ?, email = ?, phone = ?, department = ?, qualification = ?, status = ?, joined_date = ?
       WHERE id = ?`,
      [
        String(employee_code).trim(),
        String(full_name).trim(),
        String(email).trim(),
        String(phone).trim(),
        String(department).trim() || 'General',
        String(qualification).trim(),
        ['Active', 'On Leave', 'Inactive'].includes(status) ? status : 'Active',
        joined_date || existing.joined_date,
        req.params.id
      ]
    );
    const updated = queryOne('SELECT * FROM teachers WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM teachers WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Teacher not found' });
    }
    execute('DELETE FROM teachers WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
