-- The version of a goal the coordinator approved stays in force until a newer one is approved.
ALTER TABLE "iep_goal_versions" ADD COLUMN "approved_at" TIMESTAMP(3);

-- A goal approved before this takes its latest version as the approved one.
UPDATE "iep_goal_versions" v
SET "approved_at" = v."created_at"
FROM "iep_goals" g
WHERE g."id" = v."goal_id"
  AND g."review_status" = 'APPROVED'
  AND v."version" = (SELECT MAX("version") FROM "iep_goal_versions" WHERE "goal_id" = g."id");
