-- AlterTable
ALTER TABLE "guardian_access_periods" ADD COLUMN "deadline_soon_sent_at" TIMESTAMP(3),
ADD COLUMN "deadline_day_sent_at" TIMESTAMP(3);
