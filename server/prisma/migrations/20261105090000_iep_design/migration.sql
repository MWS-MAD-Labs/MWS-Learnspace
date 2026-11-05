-- CreateEnum
CREATE TYPE "IepReadiness" AS ENUM ('DRAFT', 'READY');

-- CreateEnum
CREATE TYPE "IepGoalStatus" AS ENUM ('ACTIVE', 'ACHIEVED');

-- CreateEnum
CREATE TYPE "IepAction" AS ENUM ('PLAN_CREATED', 'GOAL_ADDED', 'GOAL_REVISED', 'GOAL_REOPENED', 'READINESS_CHANGED');

-- CreateTable
CREATE TABLE "iep_plans" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "readiness" "IepReadiness" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_goals" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" "IepGoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "lifecycle_version" INTEGER NOT NULL DEFAULT 1,
    "achieved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_goal_versions" (
    "id" UUID NOT NULL,
    "goal_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "goal_text" VARCHAR(2000) NOT NULL,
    "strategy_support" VARCHAR(2000) NOT NULL,
    "success_criteria" VARCHAR(2000) NOT NULL,
    "effective_from" DATE NOT NULL,
    "effective_to" DATE,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_goal_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_goal_owners" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "member_person_id" VARCHAR(64) NOT NULL,
    "member_name" VARCHAR(150) NOT NULL,
    "member_email" VARCHAR(100) NOT NULL,

    CONSTRAINT "iep_goal_owners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_changes" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "goal_id" UUID,
    "action" "IepAction" NOT NULL,
    "reason" VARCHAR(500),
    "changed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iep_plans_student_id_key" ON "iep_plans"("student_id");

-- CreateIndex
CREATE INDEX "iep_goals_plan_id_status_idx" ON "iep_goals"("plan_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "iep_goal_versions_goal_id_version_key" ON "iep_goal_versions"("goal_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "iep_goal_owners_version_id_member_person_id_key" ON "iep_goal_owners"("version_id", "member_person_id");

-- CreateIndex
CREATE INDEX "iep_changes_plan_id_created_at_idx" ON "iep_changes"("plan_id", "created_at");

-- AddForeignKey
ALTER TABLE "iep_plans" ADD CONSTRAINT "iep_plans_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_goals" ADD CONSTRAINT "iep_goals_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_goal_versions" ADD CONSTRAINT "iep_goal_versions_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "iep_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_goal_versions" ADD CONSTRAINT "iep_goal_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_goal_owners" ADD CONSTRAINT "iep_goal_owners_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "iep_goal_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_changes" ADD CONSTRAINT "iep_changes_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "iep_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_changes" ADD CONSTRAINT "iep_changes_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "iep_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_changes" ADD CONSTRAINT "iep_changes_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
