-- AlterTable
ALTER TABLE "class_narratives" ADD COLUMN "summary_version" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "summary_done_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "class_narrative_subjects" ADD COLUMN "objective_levels" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "class_narrative_groups" ALTER COLUMN "subject_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "class_narrative_members" ALTER COLUMN "subject_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "student_reports" ADD COLUMN "highlights" VARCHAR(4000) NOT NULL DEFAULT '';
