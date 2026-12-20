ALTER TABLE "subjects"
  ALTER COLUMN "religion_codes" TYPE VARCHAR(64)[];

ALTER TABLE "students"
  ALTER COLUMN "religion_code" TYPE VARCHAR(64);

ALTER TABLE "class_narrative_groups"
  ALTER COLUMN "religion_code" TYPE VARCHAR(64);
