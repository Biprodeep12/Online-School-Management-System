/**
 * Grade & Result Auto-Calculation Utility
 * Computes percentage, letter grade, GPA points, and Pass/Fail status.
 */

const GRADE_SCALE = [
  { min: 90, grade: 'A+', gpa: 4.0, label: 'Outstanding' },
  { min: 80, grade: 'A', gpa: 3.7, label: 'Excellent' },
  { min: 70, grade: 'B+', gpa: 3.3, label: 'Very Good' },
  { min: 60, grade: 'B', gpa: 3.0, label: 'Good' },
  { min: 50, grade: 'C', gpa: 2.3, label: 'Satisfactory' },
  { min: 40, grade: 'D', gpa: 1.5, label: 'Pass' },
  { min: 0, grade: 'F', gpa: 0.0, label: 'Fail' }
];

function calculateGradeResult(marksObtained, maxMarks = 100, passPercentage = 40) {
  const obtained = Number(marksObtained);
  const max = Number(maxMarks);

  if (!Number.isFinite(obtained) || !Number.isFinite(max) || max <= 0) {
    throw new Error('Invalid marks or max_marks values');
  }
  if (obtained < 0 || obtained > max) {
    throw new Error(`Marks obtained must be between 0 and ${max}`);
  }

  const percentage = Math.round((obtained / max) * 10000) / 100;
  const band = GRADE_SCALE.find((item) => percentage >= item.min) || GRADE_SCALE[GRADE_SCALE.length - 1];
  const resultStatus = percentage >= passPercentage ? 'Pass' : 'Fail';

  return {
    marks_obtained: obtained,
    max_marks: max,
    percentage,
    grade: band.grade,
    gpa_points: band.gpa,
    performance_label: band.label,
    result_status: resultStatus
  };
}

module.exports = {
  GRADE_SCALE,
  calculateGradeResult
};
