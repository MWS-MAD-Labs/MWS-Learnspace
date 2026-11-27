-- The photos of the highlights of the month of a student, kept private; one of them is the main one.
CREATE TABLE "class_report_photos" (
    "id" UUID NOT NULL,
    "student_report_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum_sha256" CHAR(64) NOT NULL,
    "storage_key" VARCHAR(120) NOT NULL,
    "is_main" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_report_photos_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_report_photos_storage_key_key" ON "class_report_photos"("storage_key");
CREATE INDEX "class_report_photos_student_report_id_created_at_idx" ON "class_report_photos"("student_report_id", "created_at");

ALTER TABLE "class_report_photos" ADD CONSTRAINT "class_report_photos_student_report_id_fkey" FOREIGN KEY ("student_report_id") REFERENCES "student_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_report_photos" ADD CONSTRAINT "class_report_photos_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
