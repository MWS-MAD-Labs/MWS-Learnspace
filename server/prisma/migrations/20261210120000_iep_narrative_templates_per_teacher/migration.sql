-- The words for a narrative belong to the SE teacher who wrote them, not to the school. Nothing was in use yet.
DELETE FROM "iep_narrative_templates";

DROP INDEX "iep_narrative_templates_score_title_key_key";
DROP INDEX "iep_narrative_templates_score_is_active_position_idx";
ALTER TABLE "iep_narrative_templates" DROP CONSTRAINT "iep_narrative_templates_created_by_id_fkey";
ALTER TABLE "iep_narrative_templates" DROP COLUMN "created_by_id";
ALTER TABLE "iep_narrative_templates" ADD COLUMN "owner_id" UUID NOT NULL;

CREATE UNIQUE INDEX "iep_narrative_templates_owner_id_score_title_key_key" ON "iep_narrative_templates"("owner_id", "score", "title_key");
CREATE INDEX "iep_narrative_templates_owner_id_score_is_active_position_idx" ON "iep_narrative_templates"("owner_id", "score", "is_active", "position");

ALTER TABLE "iep_narrative_templates" ADD CONSTRAINT "iep_narrative_templates_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
