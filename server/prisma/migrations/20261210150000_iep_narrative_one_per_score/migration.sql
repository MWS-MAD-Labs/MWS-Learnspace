-- One text for each score for each SE teacher, not a list. Nothing was in use yet.
DELETE FROM "iep_narrative_templates";

DROP INDEX "iep_narrative_templates_owner_id_score_title_key_key";
DROP INDEX "iep_narrative_templates_owner_id_score_is_active_position_idx";
ALTER TABLE "iep_narrative_templates" DROP COLUMN "title", DROP COLUMN "title_key", DROP COLUMN "position", DROP COLUMN "is_active";

CREATE UNIQUE INDEX "iep_narrative_templates_owner_id_score_key" ON "iep_narrative_templates"("owner_id", "score");
