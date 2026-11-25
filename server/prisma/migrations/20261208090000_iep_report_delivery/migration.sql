-- The delivery of an approved weekly report to the guardians: scheduled, held, sent or failed.
CREATE TYPE "IepDeliveryState" AS ENUM ('SCHEDULED', 'HELD', 'SENT', 'FAILED');

ALTER TABLE "iep_reports" ADD COLUMN "delivery_state" "IepDeliveryState";
ALTER TABLE "iep_reports" ADD COLUMN "send_on" DATE;
ALTER TABLE "iep_reports" ADD COLUMN "delivery_note" TEXT;

CREATE INDEX "iep_reports_delivery_state_send_on_idx" ON "iep_reports"("delivery_state", "send_on");
