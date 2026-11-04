-- CreateEnum
CREATE TYPE "AttendanceCorrectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "attendance_changes" ADD COLUMN "approved_by_id" UUID;

-- CreateTable
CREATE TABLE "attendance_correction_requests" (
    "id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "status" "AttendanceCorrectionStatus" NOT NULL DEFAULT 'PENDING',
    "previous_status" "AttendanceStatus" NOT NULL,
    "previous_minutes_late" INTEGER,
    "previous_notes" VARCHAR(500),
    "proposed_status" "AttendanceStatus" NOT NULL,
    "proposed_minutes_late" INTEGER,
    "proposed_notes" VARCHAR(500),
    "record_updated_at" TIMESTAMP(3) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "decision_note" VARCHAR(300),
    "requester_seen_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_correction_requests_record_id_status_idx" ON "attendance_correction_requests"("record_id", "status");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_requested_by_id_status_idx" ON "attendance_correction_requests"("requested_by_id", "status");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_status_created_at_idx" ON "attendance_correction_requests"("status", "created_at");

-- One pending request per record: a record is corrected once at a time.
CREATE UNIQUE INDEX "attendance_correction_requests_one_pending" ON "attendance_correction_requests"("record_id") WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
