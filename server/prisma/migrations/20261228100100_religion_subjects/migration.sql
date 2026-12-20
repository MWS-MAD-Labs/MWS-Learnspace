-- Religion metadata is intentionally nullable/empty for legacy rows. Central/UAT can fill it incrementally.
CREATE TYPE "SubjectReligionCoverageMode" AS ENUM ('ALL', 'SELECTED');

ALTER TABLE "subjects"
  ADD COLUMN "is_religion_subject" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "religion_coverage_mode" "SubjectReligionCoverageMode" NOT NULL DEFAULT 'ALL',
  ADD COLUMN "religion_codes" VARCHAR(40)[] NOT NULL DEFAULT ARRAY[]::VARCHAR(40)[];

ALTER TABLE "students"
  ADD COLUMN "religion_code" VARCHAR(40),
  ADD COLUMN "religion_other_name" VARCHAR(100);

ALTER TABLE "class_narrative_subjects"
  ADD COLUMN "religion_sections" JSONB NOT NULL DEFAULT '{}';

ALTER TABLE "class_narrative_groups"
  ADD COLUMN "religion_code" VARCHAR(40);

DROP INDEX "class_narrative_groups_narrative_id_subject_id_level_key";
CREATE UNIQUE INDEX "class_narrative_groups_narrative_id_subject_id_religion_code_level_key"
  ON "class_narrative_groups"("narrative_id", "subject_id", "religion_code", "level");

CREATE INDEX "students_religion_code_idx" ON "students"("religion_code");
