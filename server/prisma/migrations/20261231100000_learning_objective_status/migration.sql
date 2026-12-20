DO $$
BEGIN
  CREATE TYPE "ClassNarrativeLearningObjectiveStatus" AS ENUM ('PENDING', 'COMPLETED', 'NOT_APPLICABLE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- AlterTable
ALTER TABLE "class_narrative_subjects"
ADD COLUMN IF NOT EXISTS "learning_objective_status" "ClassNarrativeLearningObjectiveStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN IF NOT EXISTS "learning_objective_reason" VARCHAR(300);

-- Preserve completion state from existing narratives.
UPDATE "class_narrative_subjects"
SET "learning_objective_status" = 'COMPLETED'
WHERE "done_at" IS NOT NULL;
