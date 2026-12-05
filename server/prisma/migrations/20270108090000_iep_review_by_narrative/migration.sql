-- IEP reports are reviewed through their narrative, by the phases of the unit. A report that was with the coordinator or the director under the
-- earlier review goes back to generated: the SE teacher sends it again through its narrative. The earlier reviews stay as history; reports that
-- are approved are not touched.
UPDATE "iep_reports"
SET "status" = 'GENERATED', "version" = "version" + 1
WHERE "status" IN ('COORDINATOR_REVIEW', 'DIRECTOR_REVIEW');
