ALTER TABLE "class_narratives" ADD COLUMN "grade_scopes" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "class_narrative_subjects" ADD COLUMN "grade_scopes" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "class_narrative_groups" ADD COLUMN "grade_id" UUID;

DROP INDEX IF EXISTS "class_narrative_groups_narrative_id_subject_id_level_key";
DROP INDEX IF EXISTS "class_narrative_groups_narrative_id_subject_id_religion_code_level_key";

CREATE UNIQUE INDEX "class_narrative_groups_narrative_id_subject_id_religion_code_level_grade_id_key"
  ON "class_narrative_groups"("narrative_id", "subject_id", "religion_code", "level", "grade_id");
CREATE INDEX "class_narrative_groups_narrative_id_subject_id_grade_id_idx"
  ON "class_narrative_groups"("narrative_id", "subject_id", "grade_id");

DROP INDEX IF EXISTS "class_narrative_members_narrative_id_subject_id_student_id_key";
CREATE UNIQUE INDEX "class_narrative_members_group_id_student_id_key"
  ON "class_narrative_members"("group_id", "student_id");
CREATE INDEX "class_narrative_members_narrative_id_subject_id_student_id_idx"
  ON "class_narrative_members"("narrative_id", "subject_id", "student_id");

ALTER TABLE "class_narrative_groups"
  ADD CONSTRAINT "class_narrative_groups_grade_id_fkey"
  FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
