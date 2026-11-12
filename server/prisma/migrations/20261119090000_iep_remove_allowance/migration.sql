-- A plan is one week, so there is no week left to go on without: the permission of the coordinator to make a report before
-- every week was written is removed with its table and the actions that logged it.
DELETE FROM "iep_changes" WHERE "action" IN ('REPORT_INCOMPLETE_ACKNOWLEDGED', 'INCOMPLETE_ALLOWED', 'INCOMPLETE_REVOKED');

DROP TABLE "iep_incomplete_allowances";

-- AlterEnum
BEGIN;
CREATE TYPE "IepAction_new" AS ENUM ('PLAN_CREATED', 'GOAL_ADDED', 'GOAL_REVISED', 'GOAL_REOPENED', 'READINESS_CHANGED', 'EVIDENCE_SUBMITTED', 'EVIDENCE_REOPENED', 'GOAL_ACHIEVED', 'GOAL_DELETED', 'EVIDENCE_DISCARDED', 'REPORT_DELETED', 'PLAN_DELETED', 'NOTE_ADDED', 'NOTE_RESOLVED', 'NOTE_WITHDRAWN');
ALTER TABLE "iep_changes" ALTER COLUMN "action" TYPE "IepAction_new" USING ("action"::text::"IepAction_new");
ALTER TYPE "IepAction" RENAME TO "IepAction_old";
ALTER TYPE "IepAction_new" RENAME TO "IepAction";
DROP TYPE "public"."IepAction_old";
COMMIT;
