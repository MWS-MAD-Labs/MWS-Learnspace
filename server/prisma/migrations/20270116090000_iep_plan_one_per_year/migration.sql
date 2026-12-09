-- One plan for a student in an academic year. Plans with no academic year (outside every semester) may still be many.
DROP INDEX "iep_plans_student_id_academic_year_id_idx";
CREATE UNIQUE INDEX "iep_plans_student_id_academic_year_id_key" ON "iep_plans"("student_id", "academic_year_id");
