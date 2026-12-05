-- CreateEnum
CREATE TYPE "IepNoteField" AS ENUM ('GOAL', 'STRATEGY', 'BOTH');

-- AlterTable
ALTER TABLE "iep_plan_notes" ADD COLUMN "field" "IepNoteField",
ADD COLUMN "week_starting" DATE;
