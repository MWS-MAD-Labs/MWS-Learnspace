-- CreateEnum
CREATE TYPE "MtssDecisionType" AS ENUM ('CONTINUE_TIER_1', 'START_TARGETED', 'CHANGE_SUPPORT', 'INTENSIFY', 'FADE', 'CLOSE');

-- CreateEnum
CREATE TYPE "MtssDecisionStatus" AS ENUM ('PROPOSED', 'APPROVED', 'REJECTED', 'WITHDRAWN');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MtssAction" ADD VALUE 'DECISION_PROPOSED';
ALTER TYPE "MtssAction" ADD VALUE 'DECISION_APPROVED';
ALTER TYPE "MtssAction" ADD VALUE 'DECISION_REJECTED';
ALTER TYPE "MtssAction" ADD VALUE 'DECISION_WITHDRAWN';

-- CreateTable
CREATE TABLE "mtss_decisions" (
    "id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "type" "MtssDecisionType" NOT NULL,
    "status" "MtssDecisionStatus" NOT NULL DEFAULT 'PROPOSED',
    "from_tier" "MtssTier",
    "to_tier" "MtssTier",
    "to_status" "MtssCaseStatus" NOT NULL,
    "rationale" VARCHAR(2000) NOT NULL,
    "closure_reason" VARCHAR(500),
    "next_review_at" DATE,
    "proposed_by_id" UUID NOT NULL,
    "proposed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "decision_note" VARCHAR(500),
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mtss_decisions_case_id_status_idx" ON "mtss_decisions"("case_id", "status");

-- CreateIndex
CREATE INDEX "mtss_decisions_status_proposed_at_idx" ON "mtss_decisions"("status", "proposed_at");

-- AddForeignKey
ALTER TABLE "mtss_decisions" ADD CONSTRAINT "mtss_decisions_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "mtss_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_decisions" ADD CONSTRAINT "mtss_decisions_proposed_by_id_fkey" FOREIGN KEY ("proposed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_decisions" ADD CONSTRAINT "mtss_decisions_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

