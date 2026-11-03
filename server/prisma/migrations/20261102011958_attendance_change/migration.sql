-- CreateTable
CREATE TABLE "attendance_changes" (
    "id" UUID NOT NULL,
    "record_id" UUID NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "previous_status" "AttendanceStatus",
    "previous_minutes_late" INTEGER,
    "previous_notes" VARCHAR(500),
    "status" "AttendanceStatus" NOT NULL,
    "minutes_late" INTEGER,
    "notes" VARCHAR(500),
    "reason" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attendance_changes_record_id_idx" ON "attendance_changes"("record_id");

-- AddForeignKey
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "attendance_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Records saved before this migration count as their first submit.
INSERT INTO "attendance_changes" ("id", "record_id", "changed_by_id", "status", "minutes_late", "notes", "created_at")
SELECT gen_random_uuid(), "id", "recorded_by_id", "status", "minutes_late", "notes", "created_at" FROM "attendance_records";
