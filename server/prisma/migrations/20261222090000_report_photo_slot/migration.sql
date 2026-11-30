-- The formal photo of the cover and the signature photo of the Life @ Millennia WS page are two photos of the student in a Mid Semester report.
CREATE TYPE "ReportPhotoSlot" AS ENUM ('FORMAL', 'SIGNATURE');

ALTER TABLE "class_report_photos" ADD COLUMN "slot" "ReportPhotoSlot";

-- The main photo there was is the signature one.
UPDATE "class_report_photos" p SET "slot" = 'SIGNATURE'
FROM "student_reports" s JOIN "class_reports" r ON r."id" = s."report_id"
WHERE p."student_report_id" = s."id" AND r."kind" = 'MID_SEMESTER' AND p."subject_id" IS NULL AND p."is_main" = true;

-- One photo of each slot for a student.
CREATE UNIQUE INDEX "class_report_photos_student_report_id_slot_key" ON "class_report_photos"("student_report_id", "slot") WHERE "slot" IS NOT NULL;
