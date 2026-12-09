-- The general learning focus of a monthly narrative, and the one the report keeps when the narrative is approved.
ALTER TABLE "class_narratives" ADD COLUMN "focus_general" VARCHAR(4000) NOT NULL DEFAULT '';
ALTER TABLE "class_reports" ADD COLUMN "focus_general" VARCHAR(4000) NOT NULL DEFAULT '';
