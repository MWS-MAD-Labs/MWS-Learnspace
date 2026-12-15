-- The health of a student as each Mid Semester or Semester report keeps it.
CREATE TABLE "student_health_records" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "kind" "ClassReportKind" NOT NULL,
    "height_cm" DOUBLE PRECISION,
    "weight_kg" DOUBLE PRECISION,
    "vaccines" JSONB NOT NULL,
    "health_info" VARCHAR(4000) NOT NULL DEFAULT '',
    "dietary_habits" VARCHAR(4000) NOT NULL DEFAULT '',
    "taken_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_health_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "student_health_records_student_id_semester_id_kind_key" ON "student_health_records"("student_id", "semester_id", "kind");
CREATE INDEX "student_health_records_semester_id_idx" ON "student_health_records"("semester_id");
ALTER TABLE "student_health_records" ADD CONSTRAINT "student_health_records_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_health_records" ADD CONSTRAINT "student_health_records_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
