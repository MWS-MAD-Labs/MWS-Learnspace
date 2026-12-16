-- Each unit starts its Semester chain as a copy of its Mid Semester chain, reviewers included.
INSERT INTO "unit_review_phases" ("id", "unit_id", "kind", "position", "updated_by_id", "updated_at", "created_at")
SELECT gen_random_uuid(), "unit_id", 'CLASS_SEMESTER', "position", "updated_by_id", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "unit_review_phases" WHERE "kind" = 'CLASS_MID_SEMESTER'
ON CONFLICT ("unit_id", "kind", "position") DO NOTHING;

INSERT INTO "unit_review_phase_reviewers" ("id", "phase_id", "user_id", "created_at")
SELECT gen_random_uuid(), copy."id", reviewer."user_id", CURRENT_TIMESTAMP
FROM "unit_review_phases" source
JOIN "unit_review_phase_reviewers" reviewer ON reviewer."phase_id" = source."id"
JOIN "unit_review_phases" copy ON copy."unit_id" = source."unit_id" AND copy."position" = source."position" AND copy."kind" = 'CLASS_SEMESTER'
WHERE source."kind" = 'CLASS_MID_SEMESTER'
ON CONFLICT ("phase_id", "user_id") DO NOTHING;
