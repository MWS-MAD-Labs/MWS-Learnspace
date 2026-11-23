-- What the IEP of a semester shows of the student, read from Central's Special Education roster.
ALTER TABLE "students"
  ADD COLUMN "birth_date" DATE,
  ADD COLUMN "address" VARCHAR(1000),
  ADD COLUMN "phone" VARCHAR(50),
  ADD COLUMN "iep_principal_name" VARCHAR(150),
  ADD COLUMN "iep_se_head_name" VARCHAR(150);

-- The IEP now reads these from Central and the team from the staff and parents already synced, so the sections no longer hold them.
UPDATE "iep_programs"
SET "content" = jsonb_set(
  jsonb_set("content", '{IDENTITY}', ("content"->'IDENTITY') - 'birth_date' - 'address' - 'phone'),
  '{TEAM}', jsonb_build_object('start_date', "content"->'TEAM'->'start_date')
);
