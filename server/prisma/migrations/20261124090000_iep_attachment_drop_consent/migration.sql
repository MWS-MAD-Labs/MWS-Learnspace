-- The teacher is no longer asked to confirm that the family agrees: the file is for the staff of the student only.
ALTER TABLE "iep_attachments" DROP COLUMN "consent_confirmed";
