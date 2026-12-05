-- Phases are set per kind of document: the class report keeps its phases, the IEP reports get their own. Only adds; nothing in review changes yet.
CREATE TYPE "ReviewKind" AS ENUM ('CLASS_REPORT', 'IEP_WEEKLY', 'IEP_MONTHLY', 'IEP_MID_SEMESTER', 'IEP_SEMESTER');
ALTER TABLE "unit_review_phases" ADD COLUMN "kind" "ReviewKind" NOT NULL DEFAULT 'CLASS_REPORT';
DROP INDEX "unit_review_phases_unit_id_position_key";
CREATE UNIQUE INDEX "unit_review_phases_unit_id_kind_position_key" ON "unit_review_phases"("unit_id", "kind", "position");

ALTER TYPE "IepReportStatus" ADD VALUE 'EDITOR_REVIEW';

CREATE TYPE "IepNarrativeStatus" AS ENUM ('DRAFT', 'EDITOR_REVIEW', 'REVISION_REQUESTED', 'APPROVED');
CREATE TYPE "IepNarrativePart" AS ENUM ('STRENGTHS', 'CHALLENGES', 'SPECIAL_NOTE', 'HOME_SCHOOL_POINTS', 'NARRATIVE', 'GOAL_NOTES', 'RECOMMENDATIONS');
CREATE TYPE "IepNarrativeDecision" AS ENUM ('SUBMITTED', 'APPROVED', 'REVISION_REQUESTED');

CREATE TABLE "iep_narratives" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "status" "IepNarrativeStatus" NOT NULL DEFAULT 'DRAFT',
    "review_phase" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "iep_narratives_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "iep_narratives_report_id_key" ON "iep_narratives"("report_id");
ALTER TABLE "iep_narratives" ADD CONSTRAINT "iep_narratives_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "iep_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "iep_narrative_sections" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "part" "IepNarrativePart" NOT NULL,
    "value" JSONB,
    "version" INTEGER NOT NULL DEFAULT 1,
    "done_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "iep_narrative_sections_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "iep_narrative_sections_narrative_id_part_key" ON "iep_narrative_sections"("narrative_id", "part");
ALTER TABLE "iep_narrative_sections" ADD CONSTRAINT "iep_narrative_sections_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "iep_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "iep_narrative_approvals" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "phase" INTEGER NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iep_narrative_approvals_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "iep_narrative_approvals_narrative_id_phase_user_id_key" ON "iep_narrative_approvals"("narrative_id", "phase", "user_id");
ALTER TABLE "iep_narrative_approvals" ADD CONSTRAINT "iep_narrative_approvals_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "iep_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_narrative_approvals" ADD CONSTRAINT "iep_narrative_approvals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "iep_narrative_reviews" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "decision" "IepNarrativeDecision" NOT NULL,
    "phase" INTEGER,
    "comment" VARCHAR(2000) NOT NULL DEFAULT '',
    "narrative_version" INTEGER NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iep_narrative_reviews_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "iep_narrative_reviews_narrative_id_created_at_idx" ON "iep_narrative_reviews"("narrative_id", "created_at");
ALTER TABLE "iep_narrative_reviews" ADD CONSTRAINT "iep_narrative_reviews_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "iep_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_narrative_reviews" ADD CONSTRAINT "iep_narrative_reviews_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
