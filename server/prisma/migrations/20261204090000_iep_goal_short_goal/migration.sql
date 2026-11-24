-- The short term goal of the IEP of the semester that a goal follows. Null for a goal written without one.
ALTER TABLE "iep_goal_versions" ADD COLUMN "short_goal_id" UUID;
CREATE INDEX "iep_goal_versions_short_goal_id_idx" ON "iep_goal_versions"("short_goal_id");
