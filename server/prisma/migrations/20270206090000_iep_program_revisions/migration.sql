-- Plan IEP: the notes become revision points, sent together and answered one by one.
ALTER TYPE "IepProgramAction" ADD VALUE 'NOTE_EDITED';
ALTER TYPE "IepProgramAction" ADD VALUE 'NOTE_ASKED';
ALTER TYPE "IepProgramAction" ADD VALUE 'NOTE_CLOSED';

CREATE TYPE "IepProgramNoteStatus" AS ENUM ('OPEN', 'RESOLVED', 'UNCLEAR', 'REPLIED', 'CLOSED');

ALTER TABLE "iep_programs" ADD COLUMN "revision_requested_at" TIMESTAMP(3);

ALTER TABLE "iep_program_notes"
    ADD COLUMN "status" "IepProgramNoteStatus" NOT NULL DEFAULT 'OPEN',
    ADD COLUMN "sent_at" TIMESTAMP(3),
    ADD COLUMN "round" INTEGER,
    ADD COLUMN "question" VARCHAR(500),
    ADD COLUMN "reply_to_id" UUID;

-- The notes written before were seen at once. An open one of an IEP in review waits to be sent with the request.
UPDATE "iep_program_notes" SET "status" = 'RESOLVED' WHERE "resolved_at" IS NOT NULL;
UPDATE "iep_program_notes" AS n SET "sent_at" = n."created_at", "round" = 1
FROM "iep_programs" AS p
WHERE p."id" = n."program_id" AND NOT (n."resolved_at" IS NULL AND p."status" = 'IN_REVIEW');

DROP INDEX "iep_program_notes_program_id_resolved_at_idx";
CREATE INDEX "iep_program_notes_program_id_status_idx" ON "iep_program_notes"("program_id", "status");
CREATE UNIQUE INDEX "iep_program_notes_reply_to_id_key" ON "iep_program_notes"("reply_to_id");
ALTER TABLE "iep_program_notes" ADD CONSTRAINT "iep_program_notes_reply_to_id_fkey" FOREIGN KEY ("reply_to_id") REFERENCES "iep_program_notes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
