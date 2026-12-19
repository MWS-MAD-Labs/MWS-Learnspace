-- CreateEnum
CREATE TYPE "ClassNarrativeLearningObjectiveStatus" AS ENUM ('PENDING', 'COMPLETED', 'NOT_APPLICABLE');

-- AlterTable
ALTER TABLE "class_narrative_subjects"
ADD COLUMN "learning_objective_status" "ClassNarrativeLearningObjectiveStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "learning_objective_reason" VARCHAR(300);

-- Preserve completion state from existing narratives.
UPDATE "class_narrative_subjects"
SET "learning_objective_status" = 'COMPLETED'
WHERE "done_at" IS NOT NULL;
