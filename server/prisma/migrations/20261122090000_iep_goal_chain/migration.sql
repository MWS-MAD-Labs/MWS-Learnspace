-- A goal carried into the next week is the same goal: it points to the first goal of its chain.
ALTER TABLE "iep_goals" ADD COLUMN "origin_goal_id" UUID;
CREATE INDEX "iep_goals_origin_goal_id_idx" ON "iep_goals"("origin_goal_id");
ALTER TABLE "iep_goals" ADD CONSTRAINT "iep_goals_origin_goal_id_fkey" FOREIGN KEY ("origin_goal_id") REFERENCES "iep_goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Goals made before this took their words from the latest version of a goal of the plan they were copied from. Walk the plans in
-- order, so the goal before has its chain by the time the next one looks for it.
DO $$
DECLARE
  item RECORD;
  found UUID;
BEGIN
  FOR item IN
    SELECT g.id AS goal_id, p.copied_from_id,
      (SELECT v.goal_text FROM iep_goal_versions v WHERE v.goal_id = g.id ORDER BY v.version ASC LIMIT 1) AS first_text
    FROM iep_goals g
    JOIN iep_plans p ON p.id = g.plan_id
    WHERE p.copied_from_id IS NOT NULL
    ORDER BY p.period_start ASC, g.created_at ASC
  LOOP
    SELECT COALESCE(prev.origin_goal_id, prev.id) INTO found
    FROM iep_goals prev
    WHERE prev.plan_id = item.copied_from_id
      AND (SELECT v.goal_text FROM iep_goal_versions v WHERE v.goal_id = prev.id ORDER BY v.version DESC LIMIT 1) = item.first_text
    ORDER BY prev.created_at ASC
    LIMIT 1;
    IF found IS NOT NULL THEN
      UPDATE iep_goals SET origin_goal_id = found WHERE id = item.goal_id;
    END IF;
  END LOOP;
END $$;
