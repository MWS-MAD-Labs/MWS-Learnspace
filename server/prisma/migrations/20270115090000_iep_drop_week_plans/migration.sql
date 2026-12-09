-- The plan of one week, the goal groups and the week narratives are replaced by goals reviewed one by one and picked per week.
DROP TABLE IF EXISTS "iep_week_plans";
DROP TABLE IF EXISTS "iep_week_narratives";
ALTER TABLE "iep_goals" DROP COLUMN IF EXISTS "group_id";
DROP TABLE IF EXISTS "iep_goal_groups";
DROP TYPE IF EXISTS "IepWeekPlanStatus";
