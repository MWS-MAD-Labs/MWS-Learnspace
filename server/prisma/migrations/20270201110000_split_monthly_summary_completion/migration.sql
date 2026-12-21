ALTER TABLE "class_narratives"
  ADD COLUMN "summary_focus_done_at" TIMESTAMP(3),
  ADD COLUMN "summary_levels_done_at" TIMESTAMP(3);

UPDATE "class_narratives"
SET "summary_focus_done_at" = "summary_done_at",
    "summary_levels_done_at" = "summary_done_at"
WHERE "summary_done_at" IS NOT NULL;
