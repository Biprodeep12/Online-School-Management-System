const express = require('express');
const { queryAll, queryOne, execute, transaction } = require('../db');

const router = express.Router();
const VALID_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];

router.get('/', (req, res) => {
  const { class_id, student_id, date, status, from, to } = req.query;
  const conditions = [];
  const params = [];

  if (class_id) {
    conditions.push('COALESCE(a.class_id, s.class_id) = ?');
    params.push(Number(class_id));
  }
  if (student_id) {
    conditions.push('a.student_id = ?');
    params.push(Number(student_id));
  }
  if (date) {
    conditions.push('a.date = ?');
    params.push(date);
  }
  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }
  if (from) {
    conditions.push('a.date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('a.date <= ?');
    params.push(to);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = queryAll(
    `SELECT
      a.*,
      s.roll_no,
      s.full_name AS student_name,
      c.name AS class_name
    FROM attendance a
    JOIN students s ON s.id = a.student_id
    LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
    ${whereClause}
    ORDER BY a.date DESC, s.roll_no ASC`,
    params
  );

  res.json(rows);
});

router.get('/sheet', (req, res) => {
  const { class_id, date } = req.query;
  const targetDate = date || new Date().toISOString().slice(0, 10);
  if (!class_id) {
    return res.status(400).json({ error: 'class_id is required' });
  }

  const roster = queryAll(
    `SELECT
      s.id AS student_id,
      s.roll_no,
      s.full_name AS student_name,
      s.class_id,
      c.name AS class_name,
      a.id AS attendance_id,
      a.status AS status,
      a.remarks AS remarks,
      a.marked_by AS marked_by,
      a.updated_at AS updated_at
    FROM students s
    LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN attendance a ON a.student_id = s.id AND a.date = ?
    WHERE s.class_id = ? AND s.status = 'Active'
    ORDER BY s.roll_no ASC`,
    [targetDate, Number(class_id)]
  );

  res.json({
    class_id: Number(class_id),
    date: targetDate,
    roster
  });
});

router.post('/', (req, res, next) => {
  try {
    const { student_id, date, status = 'Present', remarks = '', marked_by = 'Admin' } = req.body;
    if (!student_id || !date) {
      return res.status(400).json({ error: 'student_id and date are required' });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
    }

    const student = queryOne('SELECT id, class_id FROM students WHERE id = ?', [Number(student_id)]);
    if (!student) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const existing = queryOne('SELECT id FROM attendance WHERE student_id = ? AND date = ?', [Number(student_id), date]);

    let recordId;
    if (existing) {
      execute(
        `UPDATE attendance
         SET status = ?, remarks = ?, marked_by = ?, class_id = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [status, String(remarks).trim(), String(marked_by).trim() || 'Admin', student.class_id, existing.id]
      );
      recordId = existing.id;
    } else {
      const result = execute(
        `INSERT INTO attendance (student_id, class_id, date, status, remarks, marked_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [Number(student_id), student.class_id, date, status, String(remarks).trim(), String(marked_by).trim() || 'Admin']
      );
      recordId = result.lastInsertRowid;
    }

    const saved = queryOne(
      `SELECT a.*, s.roll_no, s.full_name AS student_name, c.name AS class_name
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       LEFT JOIN classes c ON c.id = a.class_id
       WHERE a.id = ?`,
      [recordId]
    );
    res.status(existing ? 200 : 201).json(saved);
  } catch (err) {
    next(err);
  }
});

router.post('/bulk', (req, res, next) => {
  try {
    const { class_id, date, marked_by = 'Admin', records } = req.body;
    if (!date || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'date and non-empty records array are required' });
    }

    for (const rec of records) {
      if (!rec.student_id || !VALID_STATUSES.includes(rec.status)) {
        return res.status(400).json({ error: 'Each attendance record needs a valid student_id and status' });
      }
    }

    let savedCount = 0;
    transaction(() => {
      for (const rec of records) {
        const student = queryOne('SELECT id, class_id FROM students WHERE id = ?', [Number(rec.student_id)]);
        if (!student) continue;
        const clsId = class_id ? Number(class_id) : student.class_id;
        const existing = queryOne('SELECT id FROM attendance WHERE student_id = ? AND date = ?', [student.id, date]);
        if (existing) {
          execute(
            `UPDATE attendance
             SET status = ?, remarks = ?, marked_by = ?, class_id = ?, updated_at = datetime('now')
             WHERE id = ?`,
            [rec.status, String(rec.remarks || '').trim(), String(marked_by).trim() || 'Admin', clsId, existing.id]
          );
        } else {
          execute(
            `INSERT INTO attendance (student_id, class_id, date, status, remarks, marked_by)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [student.id, clsId, date, rec.status, String(rec.remarks || '').trim(), String(marked_by).trim() || 'Admin']
          );
        }
        savedCount += 1;
      }
    });

    res.json({ saved: savedCount, date, class_id: class_id ? Number(class_id) : null });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM attendance WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }

    const {
      status = existing.status,
      remarks = existing.remarks,
      date = existing.date,
      marked_by = existing.marked_by
    } = req.body;

    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Allowed: ${VALID_STATUSES.join(', ')}` });
    }

    execute(
      `UPDATE attendance
       SET status = ?, remarks = ?, date = ?, marked_by = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [status, String(remarks).trim(), date, String(marked_by).trim() || 'Admin', req.params.id]
    );

    const updated = queryOne(
      `SELECT a.*, s.roll_no, s.full_name AS student_name, c.name AS class_name
       FROM attendance a
       JOIN students s ON s.id = a.student_id
       LEFT JOIN classes c ON c.id = COALESCE(a.class_id, s.class_id)
       WHERE a.id = ?`,
      [req.params.id]
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM attendance WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }
    execute('DELETE FROM attendance WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
