-- Plan IEP: the coordinator writes a note on a section, and it is resolved before the section, the sending and the approval go on.
ALTER TYPE "IepProgramAction" ADD VALUE 'NOTE_ADDED';
ALTER TYPE "IepProgramAction" ADD VALUE 'NOTE_RESOLVED';
ALTER TYPE "IepProgramAction" ADD VALUE 'NOTE_WITHDRAWN';

CREATE TABLE "iep_program_notes" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "section" "IepProgramSection" NOT NULL,
    "text" VARCHAR(500) NOT NULL,
    "author_id" UUID NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_program_notes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "iep_program_notes_program_id_resolved_at_idx" ON "iep_program_notes"("program_id", "resolved_at");

ALTER TABLE "iep_program_notes" ADD CONSTRAINT "iep_program_notes_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "iep_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_program_notes" ADD CONSTRAINT "iep_program_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iep_program_notes" ADD CONSTRAINT "iep_program_notes_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
