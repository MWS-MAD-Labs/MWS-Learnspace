-- AlterTable
ALTER TABLE "iep_goals" ADD COLUMN "group_id" UUID;

-- CreateTable
CREATE TABLE "iep_goal_groups" (
    "id" UUID NOT NULL,
    "week_starting" DATE NOT NULL,
    "is_rest" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_goal_groups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "iep_goal_groups_week_starting_idx" ON "iep_goal_groups"("week_starting");

-- CreateIndex
CREATE INDEX "iep_goals_group_id_idx" ON "iep_goals"("group_id");

-- AddForeignKey
ALTER TABLE "iep_goals" ADD CONSTRAINT "iep_goals_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "iep_goal_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
