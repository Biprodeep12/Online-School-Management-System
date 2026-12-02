window.OSMS = window.OSMS || {};

window.OSMS.grading = {
  GRADE_SCALE: [
    { min: 90, grade: 'A+', gpa: 4.0, label: 'Outstanding' },
    { min: 80, grade: 'A', gpa: 3.7, label: 'Excellent' },
    { min: 70, grade: 'B+', gpa: 3.3, label: 'Very Good' },
    { min: 60, grade: 'B', gpa: 3.0, label: 'Good' },
    { min: 50, grade: 'C', gpa: 2.3, label: 'Satisfactory' },
    { min: 40, grade: 'D', gpa: 1.5, label: 'Pass' },
    { min: 0, grade: 'F', gpa: 0.0, label: 'Fail' }
  ],

  calculate(marksObtained, maxMarks = 100, passPercentage = 40) {
    const obtained = Number(marksObtained);
    const max = Number(maxMarks);
    if (!Number.isFinite(obtained) || !Number.isFinite(max) || max <= 0 || obtained < 0 || obtained > max) {
      return null;
    }
    const percentage = Math.round((obtained / max) * 10000) / 100;
    const band = this.GRADE_SCALE.find((b) => percentage >= b.min) || this.GRADE_SCALE[this.GRADE_SCALE.length - 1];
    const result_status = percentage >= passPercentage ? 'Pass' : 'Fail';
    return {
      percentage,
      grade: band.grade,
      gpa_points: band.gpa,
      performance_label: band.label,
      result_status
    };
  }
};
