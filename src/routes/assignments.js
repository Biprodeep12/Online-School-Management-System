const express = require('express');
const { queryAll, queryOne, execute } = require('../db');

const router = express.Router();

const ASSIGNMENT_SELECT = `
  SELECT
    a.*,
    t.full_name AS teacher_name,
    t.employee_code AS teacher_code,
    t.department AS teacher_department,
    s.code AS subject_code,
    s.name AS subject_name,
    s.max_marks AS subject_max_marks,
    c.name AS class_name,
    c.section AS class_section
  FROM assignments a
  JOIN teachers t ON t.id = a.teacher_id
  JOIN subjects s ON s.id = a.subject_id
  JOIN classes c ON c.id = a.class_id
`;

router.get('/', (req, res) => {
  const { teacher_id, class_id, subject_id } = req.query;
  const conditions = [];
  const params = [];

  if (teacher_id) {
    conditions.push('a.teacher_id = ?');
    params.push(Number(teacher_id));
  }
  if (class_id) {
    conditions.push('a.class_id = ?');
    params.push(Number(class_id));
  }
  if (subject_id) {
    conditions.push('a.subject_id = ?');
    params.push(Number(subject_id));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = queryAll(`${ASSIGNMENT_SELECT} ${whereClause} ORDER BY c.name ASC, s.name ASC`, params);
  res.json(rows);
});

router.post('/', (req, res, next) => {
  try {
    const {
      teacher_id,
      subject_id,
      class_id,
      schedule = 'Mon / Wed / Fri · 09:00 AM',
      academic_year = '2026-2027'
    } = req.body;

    if (!teacher_id || !subject_id || !class_id) {
      return res.status(400).json({ error: 'Teacher, Subject, and Class are all required' });
    }

    const result = execute(
      `INSERT INTO assignments (teacher_id, subject_id, class_id, schedule, academic_year)
       VALUES (?, ?, ?, ?, ?)`,
      [Number(teacher_id), Number(subject_id), Number(class_id), String(schedule).trim(), String(academic_year).trim()]
    );

    const created = queryOne(`${ASSIGNMENT_SELECT} WHERE a.id = ?`, [result.lastInsertRowid]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM assignments WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Assignment not found' });
    }

    const {
      teacher_id = existing.teacher_id,
      subject_id = existing.subject_id,
      class_id = existing.class_id,
      schedule = existing.schedule,
      academic_year = existing.academic_year
    } = req.body;

    execute(
      `UPDATE assignments
       SET teacher_id = ?, subject_id = ?, class_id = ?, schedule = ?, academic_year = ?
       WHERE id = ?`,
      [
        Number(teacher_id),
        Number(subject_id),
        Number(class_id),
        String(schedule).trim(),
        String(academic_year).trim(),
        req.params.id
      ]
    );

    const updated = queryOne(`${ASSIGNMENT_SELECT} WHERE a.id = ?`, [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM assignments WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Assignment not found' });
    }
    execute('DELETE FROM assignments WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
