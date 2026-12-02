const express = require('express');
const { queryAll, queryOne, execute, transaction } = require('../db');
const { calculateGradeResult } = require('../utils/grading');

const router = express.Router();

const MARKS_SELECT = `
  SELECT
    m.*,
    s.roll_no,
    s.full_name AS student_name,
    sub.code AS subject_code,
    sub.name AS subject_name,
    c.name AS class_name
  FROM marks m
  JOIN students s ON s.id = m.student_id
  JOIN subjects sub ON sub.id = m.subject_id
  LEFT JOIN classes c ON c.id = COALESCE(m.class_id, s.class_id)
`;

router.get('/', (req, res) => {
  const { class_id, subject_id, student_id, exam_type, result_status } = req.query;
  const conditions = [];
  const params = [];

  if (class_id) {
    conditions.push('COALESCE(m.class_id, s.class_id) = ?');
    params.push(Number(class_id));
  }
  if (subject_id) {
    conditions.push('m.subject_id = ?');
    params.push(Number(subject_id));
  }
  if (student_id) {
    conditions.push('m.student_id = ?');
    params.push(Number(student_id));
  }
  if (exam_type) {
    conditions.push('m.exam_type = ?');
    params.push(exam_type);
  }
  if (result_status) {
    conditions.push('m.result_status = ?');
    params.push(result_status);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = queryAll(
    `${MARKS_SELECT} ${whereClause} ORDER BY m.updated_at DESC, s.roll_no ASC, sub.name ASC`,
    params
  );
  res.json(rows);
});

router.get('/report-card/:studentId', (req, res) => {
  const student = queryOne(
    `SELECT s.*, c.name AS class_name, c.section AS class_section
     FROM students s
     LEFT JOIN classes c ON c.id = s.class_id
     WHERE s.id = ?`,
    [req.params.studentId]
  );

  if (!student) {
    return res.status(404).json({ error: 'Student not found' });
  }

  const examType = req.query.exam_type;
  const params = [req.params.studentId];
  let examFilter = '';
  if (examType) {
    examFilter = 'AND m.exam_type = ?';
    params.push(examType);
  }

  const entries = queryAll(
    `${MARKS_SELECT} WHERE m.student_id = ? ${examFilter} ORDER BY m.exam_type ASC, sub.name ASC`,
    params
  );

  let summary = {
    total_subjects: entries.length,
    total_obtained: 0,
    total_max: 0,
    overall_percentage: 0,
    overall_grade: 'N/A',
    overall_gpa: 0,
    overall_result: 'N/A',
    passed_count: 0,
    failed_count: 0
  };

  if (entries.length > 0) {
    const totalObtained = entries.reduce((sum, item) => sum + Number(item.marks_obtained), 0);
    const totalMax = entries.reduce((sum, item) => sum + Number(item.max_marks), 0);
    const overallCalc = calculateGradeResult(totalObtained, totalMax);
    const avgGpa = Math.round((entries.reduce((sum, item) => sum + Number(item.gpa_points), 0) / entries.length) * 100) / 100;
    const passedCount = entries.filter((item) => item.result_status === 'Pass').length;
    const failedCount = entries.length - passedCount;

    summary = {
      total_subjects: entries.length,
      total_obtained: Math.round(totalObtained * 100) / 100,
      total_max: Math.round(totalMax * 100) / 100,
      overall_percentage: overallCalc.percentage,
      overall_grade: overallCalc.grade,
      overall_gpa: avgGpa,
      overall_result: failedCount > 0 ? 'Needs Improvement (Fail in 1+ subject)' : 'Pass',
      passed_count: passedCount,
      failed_count: failedCount
    };
  }

  res.json({
    student,
    entries,
    summary
  });
});

router.post('/', (req, res, next) => {
  try {
    const {
      student_id,
      subject_id,
      exam_type = 'Midterm',
      marks_obtained,
      max_marks,
      remarks = ''
    } = req.body;

    if (!student_id || !subject_id || marks_obtained === undefined || marks_obtained === '') {
      return res.status(400).json({ error: 'student_id, subject_id, and marks_obtained are required' });
    }

    const student = queryOne('SELECT id, class_id FROM students WHERE id = ?', [Number(student_id)]);
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const subject = queryOne('SELECT id, max_marks, pass_marks FROM subjects WHERE id = ?', [Number(subject_id)]);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });

    const resolvedMax = Number(max_marks) || Number(subject.max_marks) || 100;
    const passPct = subject.max_marks ? (Number(subject.pass_marks) / Number(subject.max_marks)) * 100 : 40;
    const calc = calculateGradeResult(marks_obtained, resolvedMax, passPct);

    const cleanExamType = String(exam_type).trim() || 'Midterm';
    const existing = queryOne(
      'SELECT id FROM marks WHERE student_id = ? AND subject_id = ? AND exam_type = ?',
      [student.id, subject.id, cleanExamType]
    );

    let markId;
    if (existing) {
      execute(
        `UPDATE marks
         SET class_id = ?, marks_obtained = ?, max_marks = ?, percentage = ?, grade = ?, gpa_points = ?, result_status = ?, remarks = ?, updated_at = datetime('now')
         WHERE id = ?`,
        [
          student.class_id,
          calc.marks_obtained,
          calc.max_marks,
          calc.percentage,
          calc.grade,
          calc.gpa_points,
          calc.result_status,
          String(remarks).trim(),
          existing.id
        ]
      );
      markId = existing.id;
    } else {
      const result = execute(
        `INSERT INTO marks
          (student_id, subject_id, class_id, exam_type, marks_obtained, max_marks, percentage, grade, gpa_points, result_status, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          student.id,
          subject.id,
          student.class_id,
          cleanExamType,
          calc.marks_obtained,
          calc.max_marks,
          calc.percentage,
          calc.grade,
          calc.gpa_points,
          calc.result_status,
          String(remarks).trim()
        ]
      );
      markId = result.lastInsertRowid;
    }

    const saved = queryOne(`${MARKS_SELECT} WHERE m.id = ?`, [markId]);
    res.status(existing ? 200 : 201).json(saved);
  } catch (err) {
    next(err);
  }
});

router.post('/bulk', (req, res, next) => {
  try {
    const { subject_id, exam_type = 'Midterm', max_marks, records } = req.body;
    if (!subject_id || !Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ error: 'subject_id and non-empty records array are required' });
    }

    const subject = queryOne('SELECT id, max_marks, pass_marks FROM subjects WHERE id = ?', [Number(subject_id)]);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });

    const resolvedMax = Number(max_marks) || Number(subject.max_marks) || 100;
    const passPct = subject.max_marks ? (Number(subject.pass_marks) / Number(subject.max_marks)) * 100 : 40;
    const cleanExamType = String(exam_type).trim() || 'Midterm';

    let savedCount = 0;
    transaction(() => {
      for (const rec of records) {
        if (rec.marks_obtained === '' || rec.marks_obtained === null || rec.marks_obtained === undefined) continue;
        const student = queryOne('SELECT id, class_id FROM students WHERE id = ?', [Number(rec.student_id)]);
        if (!student) continue;

        const calc = calculateGradeResult(rec.marks_obtained, resolvedMax, passPct);
        const existing = queryOne(
          'SELECT id FROM marks WHERE student_id = ? AND subject_id = ? AND exam_type = ?',
          [student.id, subject.id, cleanExamType]
        );

        if (existing) {
          execute(
            `UPDATE marks
             SET class_id = ?, marks_obtained = ?, max_marks = ?, percentage = ?, grade = ?, gpa_points = ?, result_status = ?, remarks = ?, updated_at = datetime('now')
             WHERE id = ?`,
            [
              student.class_id,
              calc.marks_obtained,
              calc.max_marks,
              calc.percentage,
              calc.grade,
              calc.gpa_points,
              calc.result_status,
              String(rec.remarks || '').trim(),
              existing.id
            ]
          );
        } else {
          execute(
            `INSERT INTO marks
              (student_id, subject_id, class_id, exam_type, marks_obtained, max_marks, percentage, grade, gpa_points, result_status, remarks)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              student.id,
              subject.id,
              student.class_id,
              cleanExamType,
              calc.marks_obtained,
              calc.max_marks,
              calc.percentage,
              calc.grade,
              calc.gpa_points,
              calc.result_status,
              String(rec.remarks || '').trim()
            ]
          );
        }
        savedCount += 1;
      }
    });

    res.json({ saved: savedCount });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM marks WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Mark record not found' });
    }

    const subject = queryOne('SELECT id, max_marks, pass_marks FROM subjects WHERE id = ?', [
      Number(req.body.subject_id || existing.subject_id)
    ]);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });

    const student = queryOne('SELECT id, class_id FROM students WHERE id = ?', [
      Number(req.body.student_id || existing.student_id)
    ]);
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const marksObtained = req.body.marks_obtained !== undefined ? req.body.marks_obtained : existing.marks_obtained;
    const maxMarks = req.body.max_marks !== undefined ? req.body.max_marks : existing.max_marks;
    const examType = req.body.exam_type !== undefined ? String(req.body.exam_type).trim() : existing.exam_type;
    const remarks = req.body.remarks !== undefined ? String(req.body.remarks).trim() : existing.remarks;

    const passPct = subject.max_marks ? (Number(subject.pass_marks) / Number(subject.max_marks)) * 100 : 40;
    const calc = calculateGradeResult(marksObtained, maxMarks, passPct);

    execute(
      `UPDATE marks
       SET student_id = ?, subject_id = ?, class_id = ?, exam_type = ?, marks_obtained = ?, max_marks = ?,
           percentage = ?, grade = ?, gpa_points = ?, result_status = ?, remarks = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [
        student.id,
        subject.id,
        student.class_id,
        examType,
        calc.marks_obtained,
        calc.max_marks,
        calc.percentage,
        calc.grade,
        calc.gpa_points,
        calc.result_status,
        remarks,
        req.params.id
      ]
    );

    const updated = queryOne(`${MARKS_SELECT} WHERE m.id = ?`, [req.params.id]);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', (req, res, next) => {
  try {
    const existing = queryOne('SELECT * FROM marks WHERE id = ?', [req.params.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Mark record not found' });
    }
    execute('DELETE FROM marks WHERE id = ?', [req.params.id]);
    res.json({ deleted: true, id: Number(req.params.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
