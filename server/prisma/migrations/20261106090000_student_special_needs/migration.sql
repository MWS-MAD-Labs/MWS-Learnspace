-- AlterTable
ALTER TABLE "students" ADD COLUMN "special_needs" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "learning_support_summary" VARCHAR(500);
