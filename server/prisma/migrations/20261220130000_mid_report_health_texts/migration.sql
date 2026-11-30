-- What the homeroom teacher says of the health of a student in the Mid Semester report.
ALTER TABLE "student_reports" ADD COLUMN "health_texts" JSONB NOT NULL DEFAULT '{}';
