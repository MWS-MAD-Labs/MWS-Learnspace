-- CreateEnum
CREATE TYPE "MtssArea" AS ENUM ('LITERACY', 'MATHEMATICS', 'INDONESIAN', 'ENGLISH', 'BEHAVIOR', 'SEL', 'ATTENDANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "MtssTier" AS ENUM ('TIER_1', 'TIER_2', 'TIER_3');

-- CreateEnum
CREATE TYPE "MtssCaseStatus" AS ENUM ('INTAKE', 'DATA_REVIEW', 'PLANNING', 'ACTIVE', 'UNDER_REVIEW', 'MONITORING', 'CLOSED');

-- CreateEnum
CREATE TYPE "MtssSafetyOutcome" AS ENUM ('CLEAR_FOR_MTSS', 'PARALLEL_FORMAL_PATHWAY', 'STOP_AND_ESCALATE');

-- CreateEnum
CREATE TYPE "MtssTeamRole" AS ENUM ('LEAD', 'MEMBER');

-- CreateEnum
CREATE TYPE "MtssAction" AS ENUM ('CASE_OPENED', 'CASE_EDITED', 'LEAD_CHANGED', 'TEAM_CHANGED', 'STRATEGY_CREATED', 'STRATEGY_EDITED', 'STRATEGY_ACTIVE_CHANGED');

-- CreateTable
CREATE TABLE "mtss_strategies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "name_key" VARCHAR(100) NOT NULL,
    "overview" VARCHAR(2000) NOT NULL,
    "how_it_works" VARCHAR(2000) NOT NULL,
    "tiers" "MtssTier"[],
    "areas" "MtssArea"[],
    "best_for" TEXT[],
    "steps" TEXT[],
    "materials" TEXT[],
    "duration_minutes" INTEGER,
    "group_friendly" BOOLEAN NOT NULL,
    "tags" TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_strategies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mtss_cases" (
    "id" UUID NOT NULL,
    "case_number" VARCHAR(20) NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "MtssCaseStatus" NOT NULL DEFAULT 'INTAKE',
    "tier" "MtssTier",
    "concern" VARCHAR(2000) NOT NULL,
    "strengths" VARCHAR(2000) NOT NULL,
    "student_voice" VARCHAR(2000),
    "family_input" VARCHAR(2000),
    "lead_id" UUID NOT NULL,
    "opened_by_id" UUID NOT NULL,
    "next_review_at" DATE,
    "closed_at" TIMESTAMP(3),
    "closure_reason" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 1,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mtss_case_areas" (
    "case_id" UUID NOT NULL,
    "area" "MtssArea" NOT NULL,

    CONSTRAINT "mtss_case_areas_pkey" PRIMARY KEY ("case_id","area")
);

-- CreateTable
CREATE TABLE "mtss_case_members" (
    "case_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "MtssTeamRole" NOT NULL,

    CONSTRAINT "mtss_case_members_pkey" PRIMARY KEY ("case_id","user_id")
);

-- CreateTable
CREATE TABLE "mtss_safety_screens" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "completed_by_id" UUID NOT NULL,
    "immediate_danger" BOOLEAN NOT NULL,
    "safeguarding" BOOLEAN NOT NULL,
    "self_harm_or_threat" BOOLEAN NOT NULL,
    "medical_concern" BOOLEAN NOT NULL,
    "developmental_need" BOOLEAN NOT NULL,
    "formal_request" BOOLEAN NOT NULL,
    "outcome" "MtssSafetyOutcome" NOT NULL,
    "pathway_reference" VARCHAR(100),
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mtss_safety_screens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mtss_changes" (
    "id" UUID NOT NULL,
    "case_id" UUID,
    "strategy_id" UUID,
    "action" "MtssAction" NOT NULL,
    "reason" VARCHAR(500),
    "changed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mtss_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mtss_strategies_name_key_key" ON "mtss_strategies"("name_key");

-- CreateIndex
CREATE INDEX "mtss_strategies_is_active_idx" ON "mtss_strategies"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "mtss_cases_case_number_key" ON "mtss_cases"("case_number");

-- CreateIndex
CREATE INDEX "mtss_cases_student_id_status_idx" ON "mtss_cases"("student_id", "status");

-- CreateIndex
CREATE INDEX "mtss_cases_lead_id_status_idx" ON "mtss_cases"("lead_id", "status");

-- CreateIndex
CREATE INDEX "mtss_case_members_user_id_idx" ON "mtss_case_members"("user_id");

-- CreateIndex
CREATE INDEX "mtss_safety_screens_case_id_completed_at_idx" ON "mtss_safety_screens"("case_id", "completed_at");

-- CreateIndex
CREATE INDEX "mtss_changes_case_id_created_at_idx" ON "mtss_changes"("case_id", "created_at");

-- CreateIndex
CREATE INDEX "mtss_changes_strategy_id_created_at_idx" ON "mtss_changes"("strategy_id", "created_at");

-- AddForeignKey
ALTER TABLE "mtss_strategies" ADD CONSTRAINT "mtss_strategies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_cases" ADD CONSTRAINT "mtss_cases_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_cases" ADD CONSTRAINT "mtss_cases_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_cases" ADD CONSTRAINT "mtss_cases_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_case_areas" ADD CONSTRAINT "mtss_case_areas_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "mtss_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_case_members" ADD CONSTRAINT "mtss_case_members_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "mtss_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_case_members" ADD CONSTRAINT "mtss_case_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_safety_screens" ADD CONSTRAINT "mtss_safety_screens_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "mtss_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_safety_screens" ADD CONSTRAINT "mtss_safety_screens_completed_by_id_fkey" FOREIGN KEY ("completed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_changes" ADD CONSTRAINT "mtss_changes_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "mtss_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_changes" ADD CONSTRAINT "mtss_changes_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "mtss_strategies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_changes" ADD CONSTRAINT "mtss_changes_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

