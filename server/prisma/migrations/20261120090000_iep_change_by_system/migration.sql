-- The plans are prepared by the system, so a change in the log may have no person behind it.
ALTER TABLE "iep_changes" ALTER COLUMN "changed_by_id" DROP NOT NULL;
