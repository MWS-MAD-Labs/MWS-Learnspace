-- The school writes the condition for reaching a goal into the goal itself ("... with a consistency of 80% in 2 months"), so a goal has
-- no separate success criteria. What was written there goes to the end of the goal, one point to a line, within the size of the column.
UPDATE "iep_goal_versions"
SET "goal_text" = LEFT("goal_text" || E'\n' || "success_criteria", 2000)
WHERE btrim("success_criteria") <> '';

ALTER TABLE "iep_goal_versions" DROP COLUMN "success_criteria";
