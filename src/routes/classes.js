const express = require('express');
const { queryAll, queryOne, execute } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const classes = queryAll(`
    SELECT
      c.*,
      (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) AS student_count,
      (SELECT COUNT(*) FROM assignments a WHERE a.class_id = c.id) AS assignment_count
    FROM classes c
    ORDER BY c.name ASC
  `);
  res.json(classes);
});

router.post('/', (req, res, next) => {
  try {
    const { name, section = 'A', room_number = '', capacity = 40 } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Class name is required' });
    }
    const cleanCapacity = Number(capacity) || 40;
    const result = execute(
      'INSERT INTO classes (name, section, room_number, capacity) VALUES (?, ?, ?, ?)',
      [String(name).trim(), String(section).trim() || 'A', String(room_number).trim(), cleanCapacity]
    );
    const created = queryOne('SELECT * FROM classes WHERE id = ?', [result.lastInsertRowid]);
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM classes WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Class not found' });
    }
    const {
      name = existing.name,
      section = existing.section,
      room_number = existing.room_number,
      capacity = existing.capacity
    } = req.body;

    if (!String(name).trim()) {
      return res.status(400).json({ error: 'Class name is required' });
    }

    execute(
      'UPDATE classes SET name = ?, section = ?, room_number = ?, capacity = ? WHERE id = ?',
      [String(name).trim(), String(section).trim() || 'A', String(room_number).trim(), Number(capacity) || 40, req.params.id]
    );
    const updated = queryOne('SELECT * FROM classes WHERE id = ?', [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM classes WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Class not found' });
    }
    execute('DELETE FROM classes WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
