const express = require('express');
const { queryAll, queryOne, execute } = require('../db');

const router = express.Router();

function generateNextRollNo() {
  const row = queryOne('SELECT MAX(id) AS max_id FROM students');
  const nextNum = 1001 + ((row && row.max_id) ? Number(row.max_id) : 0);
  return `OSMS-${nextNum}`;
}

router.get('/', (req, res) => {
  const { class_id, status, search } = req.query;
  const conditions = [];
  const params = [];

  if (class_id) {
    conditions.push('s.class_id = ?');
    params.push(Number(class_id));
  }
  if (status) {
    conditions.push('s.status = ?');
    params.push(status);
  }
  if (search && String(search).trim()) {
    const term = `%${String(search).trim()}%`;
    conditions.push('(s.full_name LIKE ? OR s.roll_no LIKE ? OR s.email LIKE ? OR c.name LIKE ?)');
    params.push(term, term, term, term);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = queryAll(
    `SELECT
      s.*,
      c.name AS class_name,
      c.section AS class_section,
      (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id) AS total_attendance_days,
      (SELECT COUNT(*) FROM attendance a WHERE a.student_id = s.id AND a.status IN ('Present', 'Late')) AS present_days,
      (SELECT ROUND(AVG(m.percentage), 1) FROM marks m WHERE m.student_id = s.id) AS avg_percentage
    FROM students s
    LEFT JOIN classes c ON c.id = s.class_id
    ${whereClause}
    ORDER BY s.id DESC`,
    params
  );

  res.json(rows);
});

router.get('/:id', (req, res) => {
  const student = queryOne(
    `SELECT s.*, c.name AS class_name, c.section AS class_section, c.room_number
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE s.id = ?`,
    [req.params.id]
  );

  if (!student) {
    return res.status(404).json({ error: 'Student not found' });
  }

  const attendanceSummary = queryOne(
    `SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
      SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
      SUM(CASE WHEN status = 'Excused' THEN 1 ELSE 0 END) AS excused
     FROM attendance WHERE student_id = ?`,
    [req.params.id]
  );

  const assignments = student.class_id
    ? queryAll(
        `SELECT a.*, sub.code AS subject_code, sub.name AS subject_name, t.full_name AS teacher_name, t.email AS teacher_email
         FROM assignments a
         JOIN subjects sub ON sub.id = a.subject_id
         JOIN teachers t ON t.id = a.teacher_id
         WHERE a.class_id = ?
         ORDER BY sub.name ASC`,
        [student.class_id]
      )
    : [];

  res.json({
    ...student,
    attendance_summary: attendanceSummary,
    assignments
  });
});

router.post('/', (req, res, next) => {
  try {
    const {
      roll_no,
      full_name,
      email = '',
      phone = '',
      gender = 'Other',
      dob = '',
      class_id = null,
      guardian_name = '',
      guardian_phone = '',
      status = 'Active',
      enrolled_date
    } = req.body;

    if (!full_name || !String(full_name).trim()) {
      return res.status(400).json({ error: 'Student full name is required' });
    }

    const finalRollNo = roll_no && String(roll_no).trim() ? String(roll_no).trim() : generateNextRollNo();
    const finalClassId = class_id ? Number(class_id) : null;
    if (finalClassId) {
      const cls = queryOne('SELECT id FROM classes WHERE id = ?', [finalClassId]);
      if (!cls) return res.status(400).json({ error: 'Selected class does not exist' });
    }

    const enrollDate = enrolled_date || new Date().toISOString().slice(0, 10);

    const result = execute(
      `INSERT INTO students
        (roll_no, full_name, email, phone, gender, dob, class_id, guardian_name, guardian_phone, status, enrolled_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        finalRollNo,
        String(full_name).trim(),
        String(email).trim(),
        String(phone).trim(),
        String(gender).trim() || 'Other',
        String(dob).trim(),
        finalClassId,
        String(guardian_name).trim(),
        String(guardian_phone).trim(),
        status === 'Inactive' ? 'Inactive' : 'Active',
        enrollDate
      ]
    );

    const created = queryOne(
      `SELECT s.*, c.name AS class_name FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`,
      [result.lastInsertRowid]
    );
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM students WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const {
      roll_no = existing.roll_no,
      full_name = existing.full_name,
      email = existing.email,
      phone = existing.phone,
      gender = existing.gender,
      dob = existing.dob,
      class_id = existing.class_id,
      guardian_name = existing.guardian_name,
      guardian_phone = existing.guardian_phone,
      status = existing.status,
      enrolled_date = existing.enrolled_date
    } = req.body;

    if (!String(full_name).trim()) {
      return res.status(400).json({ error: 'Student full name is required' });
    }

    const finalClassId = class_id === '' || class_id === null ? null : Number(class_id);
    if (finalClassId) {
      const cls = queryOne('SELECT id FROM classes WHERE id = ?', [finalClassId]);
      if (!cls) return res.status(400).json({ error: 'Selected class does not exist' });
    }

    execute(
      `UPDATE students
       SET roll_no = ?, full_name = ?, email = ?, phone = ?, gender = ?, dob = ?,
           class_id = ?, guardian_name = ?, guardian_phone = ?, status = ?, enrolled_date = ?
       WHERE id = ?`,
      [
        String(roll_no).trim(),
        String(full_name).trim(),
        String(email).trim(),
        String(phone).trim(),
        String(gender).trim() || 'Other',
        String(dob).trim(),
        finalClassId,
        String(guardian_name).trim(),
        String(guardian_phone).trim(),
        status === 'Inactive' ? 'Inactive' : 'Active',
        enrolled_date || existing.enrolled_date,
        req.params.id
      ]
    );

    const updated = queryOne(
      `SELECT s.*, c.name AS class_name FROM students s LEFT JOIN classes c ON c.id = s.class_id WHERE s.id = ?`,
      [req.params.id]
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM students WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Student not found' });
    }
    execute('DELETE FROM students WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
