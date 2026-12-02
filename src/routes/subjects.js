const express = require('express');
const { queryAll, queryOne, execute } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const rows = queryAll(`
    SELECT
      s.*,
      (SELECT COUNT(*) FROM assignments a WHERE a.subject_id = s.id) AS assignment_count
    FROM subjects s
    ORDER BY s.code ASC
  `);
  res.json(rows);
});

router.post('/', (req, res, next) => {
  try {
    const { code, name, department = 'General', max_marks = 100, pass_marks = 40 } = req.body;
    if (!code || !String(code).trim() || !name || !String(name).trim()) {
      return res.status(400).json({ error: 'Subject code and name are required' });
    }
    const maxM = Number(max_marks) || 100;
    const passM = Number(pass_marks) || 40;
    const result = execute(
      'INSERT INTO subjects (code, name, department, max_marks, pass_marks) VALUES (?, ?, ?, ?, ?)',
      [String(code).trim().toUpperCase(), String(name).trim(), String(department).trim() || 'General', maxM, passM]
    );
    const created = queryOne('SELECT * FROM subjects WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM subjects WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Subject not found' });
    }
    const {
      code = existing.code,
      name = existing.name,
      department = existing.department,
      max_marks = existing.max_marks,
      pass_marks = existing.pass_marks
    } = req.body;

    if (!String(code).trim() || !String(name).trim()) {
      return res.status(400).json({ error: 'Subject code and name are required' });
    }

    execute(
      'UPDATE subjects SET code = ?, name = ?, department = ?, max_marks = ?, pass_marks = ? WHERE id = ?',
      [
        String(code).trim().toUpperCase(),
        String(name).trim(),
        String(department).trim() || 'General',
        Number(max_marks) || 100,
        Number(pass_marks) || 40,
        req.params.id
      ]
    );
    const updated = queryOne('SELECT * FROM subjects WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM subjects WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Subject not found' });
    }
    execute('DELETE FROM subjects WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
