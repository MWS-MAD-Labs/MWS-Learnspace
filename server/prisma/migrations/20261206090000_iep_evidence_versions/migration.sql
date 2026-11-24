-- The versions of the weekly evidence: each save, submit and restore keeps the week whole.
CREATE TYPE "IepEvidenceVersionAction" AS ENUM ('SAVED', 'SUBMITTED', 'RESTORED');

CREATE TABLE "iep_evidence_versions" (
    "id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "action" "IepEvidenceVersionAction" NOT NULL,
    "snapshot" JSONB NOT NULL,
    "author_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_evidence_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_evidence_versions_evidence_id_version_number_key" ON "iep_evidence_versions"("evidence_id", "version_number");

ALTER TABLE "iep_evidence_versions" ADD CONSTRAINT "iep_evidence_versions_evidence_id_fkey" FOREIGN KEY ("evidence_id") REFERENCES "iep_weekly_evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_evidence_versions" ADD CONSTRAINT "iep_evidence_versions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Every week that already has evidence starts with one version of what it holds now.
INSERT INTO "iep_evidence_versions" ("id", "evidence_id", "version_number", "action", "snapshot", "author_id", "created_at")
SELECT
  gen_random_uuid(),
  e."id",
  1,
  CASE WHEN e."status" = 'SUBMITTED' THEN 'SUBMITTED'::"IepEvidenceVersionAction" ELSE 'SAVED'::"IepEvidenceVersionAction" END,
  jsonb_build_object(
    'strengths', e."strengths",
    'challenges', e."challenges",
    'special_note', e."special_note",
    'home_school_points', to_jsonb(e."home_school_points"),
    'entries', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'goal_id', n."goal_id",
        'goal_text', gv."goal_text",
        'score', n."score",
        'achievement_confirmed', n."achievement_confirmed",
        'strategy_support', n."strategy_support",
        'response_outcome', n."response_outcome"
      ) ORDER BY n."created_at")
      FROM "iep_evidence_entries" n
      JOIN "iep_goal_versions" gv ON gv."id" = n."goal_version_id"
      WHERE n."evidence_id" = e."id"
    ), '[]'::jsonb)
  ),
  e."author_id",
  e."updated_at"
FROM "iep_weekly_evidence" e;
