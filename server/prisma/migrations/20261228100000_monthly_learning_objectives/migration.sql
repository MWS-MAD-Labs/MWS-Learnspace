-- Custom Monthly Learning Objectives remain compatible with the existing subject-backed report snapshot.
DO $$
BEGIN
  CREATE TYPE "ClassNarrativeLearningObjectiveSource" AS ENUM ('SUBJECT', 'CUSTOM');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "class_narrative_subjects"
  ADD COLUMN "learning_objective_source" "ClassNarrativeLearningObjectiveSource" NOT NULL DEFAULT 'SUBJECT',
  ADD COLUMN "writer_person_id" VARCHAR(64);
