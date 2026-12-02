const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'osms.sqlite');

let SQL = null;
let db = null;
let dbFilePath = DEFAULT_DB_PATH;
let inTransaction = false;

function getDbPath() {
  return process.env.OSMS_DB_PATH ? path.resolve(process.env.OSMS_DB_PATH) : DEFAULT_DB_PATH;
}

function normalizeParams(params = []) {
  return params.map((value) => (value === undefined ? null : value));
}

function persistDb() {
  if (!db || inTransaction) return;
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const binary = db.export();
  fs.writeFileSync(dbFilePath, Buffer.from(binary));
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(normalizeParams(params));
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function execute(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(normalizeParams(params));
  stmt.step();
  stmt.free();
  const changes = db.getRowsModified();
  const idRow = queryOne('SELECT last_insert_rowid() AS id');
  persistDb();
  return {
    changes,
    lastInsertRowid: idRow ? idRow.id : null
  };
}

function transaction(fn) {
  inTransaction = true;
  db.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    db.run('COMMIT');
    inTransaction = false;
    persistDb();
    return result;
  } catch (err) {
    try {
      db.run('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors if transaction already closed
    }
    inTransaction = false;
    throw err;
  }
}

function createSchema() {
  db.run(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS classes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      section TEXT NOT NULL DEFAULT 'A',
      room_number TEXT NOT NULL DEFAULT '',
      capacity INTEGER NOT NULL DEFAULT 40,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      roll_no TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT 'Other',
      dob TEXT NOT NULL DEFAULT '',
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      guardian_name TEXT NOT NULL DEFAULT '',
      guardian_phone TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
      enrolled_date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teachers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_code TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      department TEXT NOT NULL DEFAULT 'General',
      qualification TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'On Leave', 'Inactive')),
      joined_date TEXT NOT NULL DEFAULT (date('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'General',
      max_marks INTEGER NOT NULL DEFAULT 100,
      pass_marks INTEGER NOT NULL DEFAULT 40,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      schedule TEXT NOT NULL DEFAULT 'Mon/Wed/Fri 09:00 AM',
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(class_id, subject_id)
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Present', 'Absent', 'Late', 'Excused')),
      remarks TEXT NOT NULL DEFAULT '',
      marked_by TEXT NOT NULL DEFAULT 'Admin',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS marks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
      exam_type TEXT NOT NULL DEFAULT 'Midterm',
      marks_obtained REAL NOT NULL,
      max_marks REAL NOT NULL DEFAULT 100,
      percentage REAL NOT NULL,
      grade TEXT NOT NULL,
      gpa_points REAL NOT NULL DEFAULT 0,
      result_status TEXT NOT NULL CHECK (result_status IN ('Pass', 'Fail')),
      remarks TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, exam_type)
    );
  `);
}

function getIsoDateOffset(daysOffset) {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  return date.toISOString().slice(0, 10);
}

function seedDemoData() {
  const { calculateGradeResult } = require('./utils/grading');

  transaction(() => {
    // Classes
    const classSeed = [
      ['Grade 9 - Section A', 'A', 'Room 101', 35],
      ['Grade 10 - Section A', 'A', 'Room 204', 40],
      ['Grade 10 - Section B', 'B', 'Room 205', 40],
      ['Grade 11 - Science', 'A', 'Lab Wing 302', 30]
    ];
    for (const c of classSeed) {
      db.run('INSERT INTO classes (name, section, room_number, capacity) VALUES (?, ?, ?, ?)', c);
    }

    // Teachers
    const teacherSeed = [
      ['TCH-101', 'Dr. Priya Sharma', 'priya.sharma@osms.edu', '+91-98101-11223', 'Mathematics', 'Ph.D. Applied Mathematics', 'Active', '2021-06-15'],
      ['TCH-102', 'Mr. Rohan Verma', 'rohan.verma@osms.edu', '+91-98101-22334', 'Computer Science', 'M.Tech CSE', 'Active', '2022-01-10'],
      ['TCH-103', 'Ms. Ananya Iyer', 'ananya.iyer@osms.edu', '+91-98101-33445', 'Sciences', 'M.Sc. Physics', 'Active', '2020-08-01'],
      ['TCH-104', 'Mr. David Fernandes', 'david.fernandes@osms.edu', '+91-98101-44556', 'Humanities', 'M.A. English Literature', 'Active', '2019-07-20'],
      ['TCH-105', 'Mrs. Kavita Nair', 'kavita.nair@osms.edu', '+91-98101-55667', 'Sciences', 'M.Sc. Chemistry', 'Active', '2023-03-12']
    ];
    for (const t of teacherSeed) {
      db.run(
        'INSERT INTO teachers (employee_code, full_name, email, phone, department, qualification, status, joined_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        t
      );
    }

    // Subjects
    const subjectSeed = [
      ['MATH101', 'Mathematics', 'Mathematics', 100, 40],
      ['CS102', 'Computer Science', 'Computer Science', 100, 40],
      ['PHY103', 'Physics', 'Sciences', 100, 40],
      ['CHEM104', 'Chemistry', 'Sciences', 100, 40],
      ['ENG105', 'English Literature', 'Humanities', 100, 40],
      ['HIST106', 'World History', 'Humanities', 100, 40]
    ];
    for (const s of subjectSeed) {
      db.run('INSERT INTO subjects (code, name, department, max_marks, pass_marks) VALUES (?, ?, ?, ?, ?)', s);
    }

    // Students (class_id 1..4)
    const studentSeed = [
      ['OSMS-1001', 'Aarav Mehta', 'aarav.mehta@student.osms.edu', '+91-99001-10001', 'Male', '2010-04-14', 2, 'Rajesh Mehta', '+91-98001-10001', 'Active', '2024-04-01'],
      ['OSMS-1002', 'Diya Nair', 'diya.nair@student.osms.edu', '+91-99001-10002', 'Female', '2010-07-22', 2, 'Suresh Nair', '+91-98001-10002', 'Active', '2024-04-01'],
      ['OSMS-1003', 'Kabir Sen', 'kabir.sen@student.osms.edu', '+91-99001-10003', 'Male', '2010-01-30', 2, 'Meera Sen', '+91-98001-10003', 'Active', '2024-04-01'],
      ['OSMS-1004', 'Zoya Khan', 'zoya.khan@student.osms.edu', '+91-99001-10004', 'Female', '2010-11-09', 2, 'Imran Khan', '+91-98001-10004', 'Active', '2024-04-02'],
      ['OSMS-1005', 'Ishaan Kulkarni', 'ishaan.k@student.osms.edu', '+91-99001-10005', 'Male', '2010-05-18', 3, 'Prakash Kulkarni', '+91-98001-10005', 'Active', '2024-04-02'],
      ['OSMS-1006', 'Mira Chatterjee', 'mira.c@student.osms.edu', '+91-99001-10006', 'Female', '2010-09-12', 3, 'Anirban Chatterjee', '+91-98001-10006', 'Active', '2024-04-03'],
      ['OSMS-1007', 'Vihaan Reddy', 'vihaan.r@student.osms.edu', '+91-99001-10007', 'Male', '2011-02-25', 1, 'Lakshmi Reddy', '+91-98001-10007', 'Active', '2025-04-01'],
      ['OSMS-1008', 'Saanvi Joshi', 'saanvi.j@student.osms.edu', '+91-99001-10008', 'Female', '2011-06-08', 1, 'Nitin Joshi', '+91-98001-10008', 'Active', '2025-04-01'],
      ['OSMS-1009', 'Aditya Bose', 'aditya.b@student.osms.edu', '+91-99001-10009', 'Male', '2009-08-19', 4, 'Subhash Bose', '+91-98001-10009', 'Active', '2023-04-01'],
      ['OSMS-1010', 'Neha Kapoor', 'neha.k@student.osms.edu', '+91-99001-10010', 'Female', '2009-12-03', 4, 'Sunita Kapoor', '+91-98001-10010', 'Active', '2023-04-01']
    ];
    for (const st of studentSeed) {
      db.run(
        'INSERT INTO students (roll_no, full_name, email, phone, gender, dob, class_id, guardian_name, guardian_phone, status, enrolled_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        st
      );
    }

    // Teacher-Subject-Class Assignments (teacher_id, subject_id, class_id, schedule, academic_year)
    const assignmentSeed = [
      [1, 1, 2, 'Mon / Wed / Fri · 09:00 AM', '2026-2027'],
      [2, 2, 2, 'Tue / Thu · 10:15 AM', '2026-2027'],
      [3, 3, 2, 'Mon / Wed · 11:30 AM', '2026-2027'],
      [4, 5, 2, 'Tue / Thu / Fri · 01:30 PM', '2026-2027'],
      [1, 1, 3, 'Tue / Thu · 09:00 AM', '2026-2027'],
      [5, 4, 3, 'Mon / Wed · 10:15 AM', '2026-2027'],
      [4, 6, 1, 'Mon / Thu · 11:30 AM', '2026-2027'],
      [1, 1, 1, 'Tue / Fri · 09:00 AM', '2026-2027'],
      [2, 2, 4, 'Mon / Wed / Fri · 02:15 PM', '2026-2027'],
      [3, 3, 4, 'Tue / Thu · 11:30 AM', '2026-2027']
    ];
    for (const a of assignmentSeed) {
      db.run(
        'INSERT INTO assignments (teacher_id, subject_id, class_id, schedule, academic_year) VALUES (?, ?, ?, ?, ?)',
        a
      );
    }

    // Attendance for recent days
    const today = getIsoDateOffset(0);
    const yesterday = getIsoDateOffset(-1);
    const twoDaysAgo = getIsoDateOffset(-2);

    const attendanceSeed = [
      // Today
      [1, 2, today, 'Present', '', 'Dr. Priya Sharma'],
      [2, 2, today, 'Present', '', 'Dr. Priya Sharma'],
      [3, 2, today, 'Late', 'Arrived 10 mins late', 'Dr. Priya Sharma'],
      [4, 2, today, 'Present', '', 'Dr. Priya Sharma'],
      [5, 3, today, 'Present', '', 'Mrs. Kavita Nair'],
      [6, 3, today, 'Absent', 'Medical leave submitted', 'Mrs. Kavita Nair'],
      [7, 1, today, 'Present', '', 'Mr. David Fernandes'],
      [8, 1, today, 'Present', '', 'Mr. David Fernandes'],
      [9, 4, today, 'Present', '', 'Mr. Rohan Verma'],
      [10, 4, today, 'Excused', 'Science Olympiad travel', 'Mr. Rohan Verma'],
      // Yesterday
      [1, 2, yesterday, 'Present', '', 'Dr. Priya Sharma'],
      [2, 2, yesterday, 'Present', '', 'Dr. Priya Sharma'],
      [3, 2, yesterday, 'Present', '', 'Dr. Priya Sharma'],
      [4, 2, yesterday, 'Absent', 'Family event', 'Dr. Priya Sharma'],
      [5, 3, yesterday, 'Present', '', 'Mrs. Kavita Nair'],
      [6, 3, yesterday, 'Present', '', 'Mrs. Kavita Nair'],
      [7, 1, yesterday, 'Late', 'Bus delay', 'Mr. David Fernandes'],
      [8, 1, yesterday, 'Present', '', 'Mr. David Fernandes'],
      [9, 4, yesterday, 'Present', '', 'Mr. Rohan Verma'],
      [10, 4, yesterday, 'Present', '', 'Mr. Rohan Verma'],
      // Two days ago
      [1, 2, twoDaysAgo, 'Present', '', 'Dr. Priya Sharma'],
      [2, 2, twoDaysAgo, 'Present', '', 'Dr. Priya Sharma'],
      [3, 2, twoDaysAgo, 'Absent', 'Fever', 'Dr. Priya Sharma'],
      [4, 2, twoDaysAgo, 'Present', '', 'Dr. Priya Sharma'],
      [9, 4, twoDaysAgo, 'Present', '', 'Mr. Rohan Verma'],
      [10, 4, twoDaysAgo, 'Present', '', 'Mr. Rohan Verma']
    ];
    for (const att of attendanceSeed) {
      db.run(
        'INSERT INTO attendance (student_id, class_id, date, status, remarks, marked_by) VALUES (?, ?, ?, ?, ?, ?)',
        att
      );
    }

    // Marks (Midterm & Unit Test)
    const rawMarks = [
      // Grade 10-A students (ids 1..4) across Math(1), CS(2), Physics(3), English(5)
      [1, 1, 2, 'Midterm', 94, 100, 'Strong problem solving'],
      [1, 2, 2, 'Midterm', 91, 100, 'Clean project code'],
      [1, 3, 2, 'Midterm', 86, 100, 'Consistent lab work'],
      [1, 5, 2, 'Midterm', 82, 100, 'Well structured essays'],
      [1, 1, 2, 'Unit Test', 46, 50, 'Top of class'],

      [2, 1, 2, 'Midterm', 88, 100, 'Very good accuracy'],
      [2, 2, 2, 'Midterm', 95, 100, 'Highest in CS'],
      [2, 3, 2, 'Midterm', 84, 100, 'Good analytical skills'],
      [2, 5, 2, 'Midterm', 90, 100, 'Excellent comprehension'],

      [3, 1, 2, 'Midterm', 64, 100, 'Needs practice in geometry'],
      [3, 2, 2, 'Midterm', 73, 100, 'Steady progress'],
      [3, 3, 2, 'Midterm', 58, 100, 'Review numericals'],
      [3, 5, 2, 'Midterm', 71, 100, 'Good participation'],

      [4, 1, 2, 'Midterm', 79, 100, 'Good improvement'],
      [4, 2, 2, 'Midterm', 83, 100, 'Strong logic'],
      [4, 3, 2, 'Midterm', 36, 100, 'Requires remedial coaching'],
      [4, 5, 2, 'Midterm', 85, 100, 'Articulate writing'],

      // Grade 10-B (ids 5, 6)
      [5, 1, 3, 'Midterm', 77, 100, 'Good effort'],
      [5, 4, 3, 'Midterm', 81, 100, 'Great titration lab'],
      [6, 1, 3, 'Midterm', 92, 100, 'Outstanding'],
      [6, 4, 3, 'Midterm', 89, 100, 'Very thorough'],

      // Grade 9-A (ids 7, 8)
      [7, 1, 1, 'Midterm', 68, 100, 'Improving'],
      [7, 6, 1, 'Midterm', 74, 100, 'Good timeline analysis'],
      [8, 1, 1, 'Midterm', 85, 100, 'Consistent'],
      [8, 6, 1, 'Midterm', 91, 100, 'Insightful essays'],

      // Grade 11-Science (ids 9, 10)
      [9, 2, 4, 'Midterm', 96, 100, 'Exceptional algorithms'],
      [9, 3, 4, 'Midterm', 89, 100, 'Strong mechanics'],
      [10, 2, 4, 'Midterm', 87, 100, 'Great debugging'],
      [10, 3, 4, 'Midterm', 93, 100, 'Top experimental score']
    ];

    for (const [studentId, subjectId, classId, examType, obtained, maxMarks, remarks] of rawMarks) {
      const calc = calculateGradeResult(obtained, maxMarks);
      db.run(
        `INSERT INTO marks
          (student_id, subject_id, class_id, exam_type, marks_obtained, max_marks, percentage, grade, gpa_points, result_status, remarks)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          studentId,
          subjectId,
          classId,
          examType,
          calc.marks_obtained,
          calc.max_marks,
          calc.percentage,
          calc.grade,
          calc.gpa_points,
          calc.result_status,
          remarks
        ]
      );
    }
  });
}

async function initDb() {
  if (!SQL) {
    SQL = await initSqlJs();
  }
  dbFilePath = getDbPath();
  const hasExistingFile = fs.existsSync(dbFilePath);

  if (hasExistingFile) {
    const fileBuffer = fs.readFileSync(dbFilePath);
    db = new SQL.Database(fileBuffer);
    createSchema();
    // If file existed but had no classes yet, seed it
    const classCount = queryOne('SELECT COUNT(*) AS count FROM classes');
    if (!classCount || classCount.count === 0) {
      seedDemoData();
    }
  } else {
    db = new SQL.Database();
    createSchema();
    seedDemoData();
  }

  return db;
}

function resetDemoData() {
  transaction(() => {
    db.run('DELETE FROM marks');
    db.run('DELETE FROM attendance');
    db.run('DELETE FROM assignments');
    db.run('DELETE FROM students');
    db.run('DELETE FROM subjects');
    db.run('DELETE FROM teachers');
    db.run('DELETE FROM classes');
    db.run("DELETE FROM sqlite_sequence WHERE name IN ('marks','attendance','assignments','students','subjects','teachers','classes')");
  });
  seedDemoData();
}

module.exports = {
  initDb,
  queryAll,
  queryOne,
  execute,
  transaction,
  resetDemoData,
  getDbPath
};
