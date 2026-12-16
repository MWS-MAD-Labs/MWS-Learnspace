-- Each unit starts its Mid Semester and Semester chain as a copy of the chain it used for every class report, reviewers included.
INSERT INTO "unit_review_phases" ("id", "unit_id", "kind", "position", "name", "updated_by_id", "updated_at", "created_at")
SELECT gen_random_uuid(), "unit_id", 'CLASS_PERIOD', "position", "name", "updated_by_id", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "unit_review_phases" WHERE "kind" = 'CLASS_REPORT'
ON CONFLICT ("unit_id", "kind", "position") DO NOTHING;

INSERT INTO "unit_review_phase_reviewers" ("id", "phase_id", "user_id", "created_at")
SELECT gen_random_uuid(), copy."id", reviewer."user_id", CURRENT_TIMESTAMP
FROM "unit_review_phases" source
JOIN "unit_review_phase_reviewers" reviewer ON reviewer."phase_id" = source."id"
JOIN "unit_review_phases" copy ON copy."unit_id" = source."unit_id" AND copy."position" = source."position" AND copy."kind" = 'CLASS_PERIOD'
WHERE source."kind" = 'CLASS_REPORT'
ON CONFLICT ("phase_id", "user_id") DO NOTHING;
