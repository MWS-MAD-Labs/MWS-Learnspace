-- The words a teacher keeps for a subject may be for one grade; what was kept is for every grade.
ALTER TABLE "class_report_texts" ADD COLUMN "grade_key" VARCHAR(40) NOT NULL DEFAULT '';
DROP INDEX "class_report_texts_owner_id_kind_field_level_subject_key_key";
CREATE UNIQUE INDEX "class_report_texts_owner_id_kind_field_level_subject_key_grade_key_key" ON "class_report_texts"("owner_id", "kind", "field", "level", "subject_key", "grade_key");
