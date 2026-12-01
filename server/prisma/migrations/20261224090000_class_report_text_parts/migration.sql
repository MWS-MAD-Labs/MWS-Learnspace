-- The words a teacher keeps are for a part of a report of a kind, and for a subject or every subject. What was kept is the highlight of the monthly report.
ALTER TABLE "class_report_texts" ADD COLUMN "kind" "ClassReportKind" NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE "class_report_texts" ADD COLUMN "field" VARCHAR(40) NOT NULL DEFAULT 'highlight';
ALTER TABLE "class_report_texts" ADD COLUMN "subject_key" VARCHAR(40) NOT NULL DEFAULT '';
ALTER TABLE "class_report_texts" ALTER COLUMN "level" SET DEFAULT 0;
ALTER TABLE "class_report_texts" ALTER COLUMN "text" TYPE VARCHAR(4000);

DROP INDEX "class_report_texts_owner_id_level_key";
CREATE UNIQUE INDEX "class_report_texts_owner_id_kind_field_level_subject_key_key" ON "class_report_texts"("owner_id", "kind", "field", "level", "subject_key");
