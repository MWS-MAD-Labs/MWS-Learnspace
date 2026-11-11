-- AlterEnum
ALTER TYPE "IepAction" ADD VALUE 'REPORT_INCOMPLETE_ACKNOWLEDGED';

-- AlterTable
ALTER TABLE "guardian_portal_settings" DROP COLUMN "close_minute",
DROP COLUMN "days",
DROP COLUMN "open_minute";

-- DropEnum
DROP TYPE "PortalDay";

-- CreateTable
CREATE TABLE "guardian_access_periods" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "opens_on" DATE NOT NULL,
    "closes_on" DATE NOT NULL,
    "fill_deadline" DATE NOT NULL,
    "covers_from" DATE,
    "covers_to" DATE,
    "opened_notice_sent_at" TIMESTAMP(3),
    "closing_notice_sent_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "guardian_access_periods_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "guardian_access_periods_opens_on_closes_on_idx" ON "guardian_access_periods"("opens_on", "closes_on");

-- AddForeignKey
ALTER TABLE "guardian_access_periods" ADD CONSTRAINT "guardian_access_periods_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
