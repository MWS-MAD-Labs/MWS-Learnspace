-- What the coordinator asks to be put right in the week of a weekly report, field by field.
CREATE TYPE "IepRevisionTarget" AS ENUM ('SCORE', 'STRATEGY', 'RESPONSE', 'STRENGTHS', 'CHALLENGES', 'SPECIAL_NOTE', 'HOME_POINT', 'PHOTO');

CREATE TABLE "iep_revision_items" (
    "id" UUID NOT NULL,
    "review_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "target" "IepRevisionTarget" NOT NULL,
    "ref" VARCHAR(64),
    "comment" VARCHAR(500) NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_revision_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_revision_items_review_id_target_ref_key" ON "iep_revision_items"("review_id", "target", "ref");
CREATE INDEX "iep_revision_items_report_id_idx" ON "iep_revision_items"("report_id");

ALTER TABLE "iep_revision_items" ADD CONSTRAINT "iep_revision_items_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "iep_report_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_revision_items" ADD CONSTRAINT "iep_revision_items_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
