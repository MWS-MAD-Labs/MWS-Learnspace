-- The review chain of stages becomes phases with named reviewers; the old chains are dropped and the units fall back to one phase held by report.manage.
DROP TABLE "unit_review_chains";

ALTER TABLE "class_narratives" RENAME COLUMN "review_stage" TO "review_phase";
ALTER TABLE "class_narrative_reviews" DROP COLUMN "stage";
ALTER TABLE "class_narrative_reviews" ADD COLUMN "phase" INTEGER;
DROP TYPE "ReviewStage";

-- CreateTable
CREATE TABLE "unit_review_phases" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "unit_review_phases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "unit_review_phases_unit_id_position_key" ON "unit_review_phases"("unit_id", "position");
ALTER TABLE "unit_review_phases" ADD CONSTRAINT "unit_review_phases_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "unit_review_phase_reviewers" (
    "id" UUID NOT NULL,
    "phase_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "unit_review_phase_reviewers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "unit_review_phase_reviewers_phase_id_user_id_key" ON "unit_review_phase_reviewers"("phase_id", "user_id");
CREATE INDEX "unit_review_phase_reviewers_user_id_idx" ON "unit_review_phase_reviewers"("user_id");
ALTER TABLE "unit_review_phase_reviewers" ADD CONSTRAINT "unit_review_phase_reviewers_phase_id_fkey" FOREIGN KEY ("phase_id") REFERENCES "unit_review_phases"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "unit_review_phase_reviewers" ADD CONSTRAINT "unit_review_phase_reviewers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "class_narrative_approvals" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "phase" INTEGER NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "class_narrative_approvals_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "class_narrative_approvals_narrative_id_phase_user_id_key" ON "class_narrative_approvals"("narrative_id", "phase", "user_id");
ALTER TABLE "class_narrative_approvals" ADD CONSTRAINT "class_narrative_approvals_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "class_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_narrative_approvals" ADD CONSTRAINT "class_narrative_approvals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
