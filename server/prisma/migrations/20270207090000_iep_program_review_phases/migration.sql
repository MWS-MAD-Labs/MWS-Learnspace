-- Plan IEP: reviewed phase by phase, as the reports are, once Report Setup holds phases for the unit.
ALTER TYPE "ReviewKind" ADD VALUE 'IEP_PROGRAM';
ALTER TYPE "IepProgramAction" ADD VALUE 'PHASE_APPROVED';

ALTER TABLE "iep_programs" ADD COLUMN "review_phase" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "iep_program_approvals" (
    "id" UUID NOT NULL,
    "program_id" UUID NOT NULL,
    "phase" INTEGER NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_program_approvals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_program_approvals_program_id_phase_user_id_key" ON "iep_program_approvals"("program_id", "phase", "user_id");

ALTER TABLE "iep_program_approvals" ADD CONSTRAINT "iep_program_approvals_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "iep_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_program_approvals" ADD CONSTRAINT "iep_program_approvals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
