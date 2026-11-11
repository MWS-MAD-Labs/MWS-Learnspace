-- AlterEnum
ALTER TYPE "IepAction" ADD VALUE 'NOTE_ADDED';
ALTER TYPE "IepAction" ADD VALUE 'NOTE_RESOLVED';
ALTER TYPE "IepAction" ADD VALUE 'NOTE_WITHDRAWN';

-- CreateTable
CREATE TABLE "iep_plan_notes" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "goal_id" UUID,
    "text" VARCHAR(500) NOT NULL,
    "author_id" UUID NOT NULL,
    "resolved_at" TIMESTAMP(3),
    "resolved_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_plan_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iep_plan_notes_plan_id_resolved_at_idx" ON "iep_plan_notes"("plan_id", "resolved_at");

-- AddForeignKey
ALTER TABLE "iep_plan_notes" ADD CONSTRAINT "iep_plan_notes_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_plan_notes" ADD CONSTRAINT "iep_plan_notes_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "iep_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_plan_notes" ADD CONSTRAINT "iep_plan_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_plan_notes" ADD CONSTRAINT "iep_plan_notes_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
