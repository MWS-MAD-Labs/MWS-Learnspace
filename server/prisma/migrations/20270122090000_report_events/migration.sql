-- The Gallery of an event of the narrative, and the events as the report of each student keeps them.
ALTER TABLE "class_report_photos" ADD COLUMN "event_id" UUID;
CREATE INDEX "class_report_photos_event_id_idx" ON "class_report_photos"("event_id");
ALTER TABLE "class_report_photos" ADD CONSTRAINT "class_report_photos_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "class_narrative_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "student_report_events" (
    "id" UUID NOT NULL,
    "student_report_id" UUID NOT NULL,
    "event_id" UUID,
    "title" VARCHAR(80) NOT NULL,
    "text" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_report_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "student_report_events_student_report_id_idx" ON "student_report_events"("student_report_id");
CREATE INDEX "student_report_events_event_id_idx" ON "student_report_events"("event_id");
ALTER TABLE "student_report_events" ADD CONSTRAINT "student_report_events_student_report_id_fkey" FOREIGN KEY ("student_report_id") REFERENCES "student_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "student_report_events" ADD CONSTRAINT "student_report_events_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "class_narrative_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;
