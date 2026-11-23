-- The strengths, the challenges and the points for the home are written once for a week, not for each goal.
ALTER TABLE "iep_weekly_evidence"
  ADD COLUMN "strengths" VARCHAR(2000) NOT NULL DEFAULT '',
  ADD COLUMN "challenges" VARCHAR(2000) NOT NULL DEFAULT '',
  ADD COLUMN "special_note" VARCHAR(2000),
  ADD COLUMN "home_school_points" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- A week keeps what its first entry said: strengths, support needs as the challenges, and the home connection as points, one for
-- each line.
UPDATE "iep_weekly_evidence" w
SET "strengths" = first."strengths",
    "challenges" = first."support_needs",
    "home_school_points" = ARRAY(
      SELECT line FROM unnest(string_to_array(first."home_school_connection", E'\n')) AS line WHERE btrim(line) <> ''
    )
FROM (
  SELECT DISTINCT ON ("evidence_id") "evidence_id", "strengths", "support_needs", "home_school_connection"
  FROM "iep_evidence_entries"
  ORDER BY "evidence_id", "created_at"
) first
WHERE first."evidence_id" = w."id";

ALTER TABLE "iep_evidence_entries"
  DROP COLUMN "strengths",
  DROP COLUMN "support_needs",
  DROP COLUMN "home_school_connection",
  DROP COLUMN "activity",
  DROP COLUMN "setting",
  DROP COLUMN "frequency";
