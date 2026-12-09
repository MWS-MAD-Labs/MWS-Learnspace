-- Merges the plans of a student in one academic year into one plan: the earliest plan stays and takes in the rest.
-- Run through `bun run iep:merge-plans`, not as a migration: the services read a plan as one period until they are changed.
-- A plan outside every academic year (academic_year_id null) is left as it is.

-- Which plan each plan joins.
CREATE TEMP TABLE merge_plans ON COMMIT DROP AS
SELECT p."id", FIRST_VALUE(p."id") OVER (PARTITION BY p."student_id", p."academic_year_id" ORDER BY p."period_start", p."id") AS "survivor_id"
FROM "iep_plans" p WHERE p."academic_year_id" IS NOT NULL;

-- A goal carried into a later plan is the same goal: it joins the first goal of its chain when both are in the same year.
CREATE TEMP TABLE merge_goals ON COMMIT DROP AS
SELECT g."id" AS "member_id", g."origin_goal_id" AS "root_id"
FROM "iep_goals" g
JOIN "merge_plans" mp ON mp."id" = g."plan_id"
JOIN "iep_goals" r ON r."id" = g."origin_goal_id" AND r."origin_goal_id" IS NULL
JOIN "merge_plans" rp ON rp."id" = r."plan_id"
WHERE mp."survivor_id" = rp."survivor_id" AND g."id" <> r."id";

-- The versions of a chain are numbered again in the order they were written. A negative number first keeps (goal_id, version) unique on the way.
CREATE TEMP TABLE merge_versions ON COMMIT DROP AS
SELECT v."id", COALESCE(mg."root_id", v."goal_id") AS "root_id",
  ROW_NUMBER() OVER (PARTITION BY COALESCE(mg."root_id", v."goal_id") ORDER BY p."period_start", v."version") AS "new_version"
FROM "iep_goal_versions" v
JOIN "iep_goals" g ON g."id" = v."goal_id"
JOIN "iep_plans" p ON p."id" = g."plan_id"
LEFT JOIN "merge_goals" mg ON mg."member_id" = v."goal_id"
WHERE v."goal_id" IN (SELECT "root_id" FROM "merge_goals") OR v."goal_id" IN (SELECT "member_id" FROM "merge_goals");

UPDATE "iep_goal_versions" v SET "goal_id" = m."root_id", "version" = -m."new_version" FROM "merge_versions" m WHERE v."id" = m."id";
UPDATE "iep_goal_versions" v SET "version" = -v."version" FROM "merge_versions" m WHERE v."id" = m."id";

-- The goal that stays stands where its last link stood.
UPDATE "iep_goals" r SET "status" = l."status", "achieved_at" = l."achieved_at", "lifecycle_version" = l."lifecycle_version", "review_status" = l."review_status"
FROM (
  SELECT DISTINCT ON (mg."root_id") mg."root_id", g."status", g."achieved_at", g."lifecycle_version", g."review_status"
  FROM "merge_goals" mg JOIN "iep_goals" g ON g."id" = mg."member_id" JOIN "iep_plans" p ON p."id" = g."plan_id"
  ORDER BY mg."root_id", p."period_start" DESC
) l WHERE r."id" = l."root_id";

UPDATE "iep_evidence_entries" t SET "goal_id" = mg."root_id" FROM "merge_goals" mg WHERE t."goal_id" = mg."member_id";
UPDATE "iep_week_goals" t SET "goal_id" = mg."root_id" FROM "merge_goals" mg WHERE t."goal_id" = mg."member_id";
UPDATE "iep_plan_notes" t SET "goal_id" = mg."root_id" FROM "merge_goals" mg WHERE t."goal_id" = mg."member_id";
UPDATE "iep_changes" t SET "goal_id" = mg."root_id" FROM "merge_goals" mg WHERE t."goal_id" = mg."member_id";
DELETE FROM "iep_goals" WHERE "id" IN (SELECT "member_id" FROM "merge_goals");

-- What belonged to a plan now belongs to the plan that stays.
UPDATE "iep_goals" t SET "plan_id" = mp."survivor_id" FROM "merge_plans" mp WHERE t."plan_id" = mp."id" AND mp."id" <> mp."survivor_id";
UPDATE "iep_changes" t SET "plan_id" = mp."survivor_id" FROM "merge_plans" mp WHERE t."plan_id" = mp."id" AND mp."id" <> mp."survivor_id";
UPDATE "iep_plan_notes" t SET "plan_id" = mp."survivor_id" FROM "merge_plans" mp WHERE t."plan_id" = mp."id" AND mp."id" <> mp."survivor_id";
UPDATE "iep_weekly_evidence" t SET "plan_id" = mp."survivor_id" FROM "merge_plans" mp WHERE t."plan_id" = mp."id" AND mp."id" <> mp."survivor_id";
UPDATE "iep_reports" t SET "plan_id" = mp."survivor_id" FROM "merge_plans" mp WHERE t."plan_id" = mp."id" AND mp."id" <> mp."survivor_id";
UPDATE "iep_week_goals" t SET "plan_id" = mp."survivor_id" FROM "merge_plans" mp WHERE t."plan_id" = mp."id" AND mp."id" <> mp."survivor_id";

-- The plan that stays covers the whole span, is never closed, and is ready when any of its parts was.
UPDATE "iep_plans" s SET "period_start" = a."ps", "period_end" = a."pe", "weeks" = a."w",
  "readiness" = (CASE WHEN a."ready" THEN 'READY' ELSE 'DRAFT' END)::"IepReadiness", "closed_at" = NULL, "copied_from_id" = NULL, "version" = s."version" + 1
FROM (
  SELECT mp."survivor_id", MIN(p."period_start") AS "ps", MAX(p."period_end") AS "pe", SUM(p."weeks") AS "w", BOOL_OR(p."readiness" = 'READY') AS "ready"
  FROM "merge_plans" mp JOIN "iep_plans" p ON p."id" = mp."id"
  GROUP BY mp."survivor_id" HAVING COUNT(*) > 1
) a WHERE s."id" = a."survivor_id";

DELETE FROM "iep_plans" WHERE "id" IN (SELECT "id" FROM "merge_plans" WHERE "id" <> "survivor_id");
