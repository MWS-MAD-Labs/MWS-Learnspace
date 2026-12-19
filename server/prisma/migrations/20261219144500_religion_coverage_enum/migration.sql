-- The first UAT migration used a text column for the Prisma enum. Normalize existing databases.
DO $$
BEGIN
  CREATE TYPE "SubjectReligionCoverageMode" AS ENUM ('ALL', 'SELECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "subjects" ALTER COLUMN "religion_coverage_mode" DROP DEFAULT;
ALTER TABLE "subjects"
  ALTER COLUMN "religion_coverage_mode" TYPE "SubjectReligionCoverageMode"
  USING "religion_coverage_mode"::"SubjectReligionCoverageMode";
ALTER TABLE "subjects" ALTER COLUMN "religion_coverage_mode" SET DEFAULT 'ALL';
