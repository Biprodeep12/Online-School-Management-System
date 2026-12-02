const express = require('express');
const { queryAll, queryOne, resetDemoData } = require('../db');

const router = express.Router();

router.get('/dashboard', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const counts = queryOne(`
    SELECT
      (SELECT COUNT(*) FROM students) AS total_students,
      (SELECT COUNT(*) FROM students WHERE status = 'Active') AS active_students,
      (SELECT COUNT(*) FROM teachers) AS total_teachers,
      (SELECT COUNT(*) FROM teachers WHERE status = 'Active') AS active_teachers,
      (SELECT COUNT(*) FROM classes) AS total_classes,
      (SELECT COUNT(*) FROM subjects) AS total_subjects,
      (SELECT COUNT(*) FROM assignments) AS total_assignments
  `);

  const todayAttendance = queryOne(
    `SELECT
      COUNT(*) AS marked_count,
      SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present_count,
      SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
      SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late_count,
      SUM(CASE WHEN status = 'Excused' THEN 1 ELSE 0 END) AS excused_count
     FROM attendance
     WHERE date = ?`,
    [today]
  );

  const overallAttendance = queryOne(`
    SELECT
      COUNT(*) AS total_records,
      SUM(CASE WHEN status IN ('Present', 'Late') THEN 1 ELSE 0 END) AS attended_records
    FROM attendance
  `);

  const gradeStats = queryOne(`
    SELECT
      COUNT(*) AS total_entries,
      ROUND(AVG(percentage), 1) AS average_percentage,
      SUM(CASE WHEN result_status = 'Pass' THEN 1 ELSE 0 END) AS pass_count,
      SUM(CASE WHEN result_status = 'Fail' THEN 1 ELSE 0 END) AS fail_count
    FROM marks
  `);

  const gradeDistribution = queryAll(`
    SELECT grade, COUNT(*) AS count
    FROM marks
    GROUP BY grade
    ORDER BY
      CASE grade
        WHEN 'A+' THEN 1
        WHEN 'A' THEN 2
        WHEN 'B+' THEN 3
        WHEN 'B' THEN 4
        WHEN 'C' THEN 5
        WHEN 'D' THEN 6
        ELSE 7
      END
  `);

  const classBreakdown = queryAll(`
    SELECT
      c.id,
      c.name,
      c.room_number,
      c.capacity,
      COUNT(DISTINCT s.id) AS student_count,
      COUNT(DISTINCT a.id) AS assignment_count
    FROM classes c
    LEFT JOIN students s ON s.class_id = c.id
    LEFT JOIN assignments a ON a.class_id = c.id
    GROUP BY c.id
    ORDER BY c.name ASC
  `);

  const recentAttendanceByDate = queryAll(`
    SELECT
      date,
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'Present' THEN 1 ELSE 0 END) AS present,
      SUM(CASE WHEN status = 'Absent' THEN 1 ELSE 0 END) AS absent,
      SUM(CASE WHEN status = 'Late' THEN 1 ELSE 0 END) AS late,
      SUM(CASE WHEN status = 'Excused' THEN 1 ELSE 0 END) AS excused
    FROM attendance
    GROUP BY date
    ORDER BY date DESC
    LIMIT 5
  `);

  const attendanceRate =
    overallAttendance && overallAttendance.total_records > 0
      ? Math.round((overallAttendance.attended_records / overallAttendance.total_records) * 1000) / 10
      : 0;

  const passRate =
    gradeStats && gradeStats.total_entries > 0
      ? Math.round((gradeStats.pass_count / gradeStats.total_entries) * 1000) / 10
      : 0;

  res.json({
    today,
    counts,
    today_attendance: todayAttendance,
    attendance_rate: attendanceRate,
    grade_stats: {
      ...(gradeStats || {}),
      pass_rate: passRate
    },
    grade_distribution: gradeDistribution,
    class_breakdown: classBreakdown,
    recent_attendance: recentAttendanceByDate
  });
});

router.post('/demo/reset', (req, res, next) => {
  try {
    resetDemoData();
    res.json({ reset: true, message: 'Demo dataset restored cleanly' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
