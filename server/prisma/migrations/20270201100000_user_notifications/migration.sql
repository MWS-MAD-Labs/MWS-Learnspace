CREATE TYPE "UserNotificationKind" AS ENUM (
  'CLASS_REPORT_SUBMITTED',
  'CLASS_REPORT_REVISION_REQUESTED',
  'CLASS_REPORT_REVIEW_ADVANCED',
  'CLASS_REPORT_APPROVED',
  'CLASS_REPORT_RETURNED_TO_DRAFT'
);

CREATE TABLE "user_notifications" (
  "id" UUID NOT NULL,
  "recipient_id" UUID NOT NULL,
  "source_event_id" UUID NOT NULL,
  "kind" "UserNotificationKind" NOT NULL,
  "class_id" UUID NOT NULL,
  "report_kind" "ClassReportKind" NOT NULL,
  "period" DATE NOT NULL,
  "read_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "user_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_notifications_recipient_id_source_event_id_key"
  ON "user_notifications"("recipient_id", "source_event_id");
CREATE INDEX "user_notifications_recipient_id_read_at_created_at_idx"
  ON "user_notifications"("recipient_id", "read_at", "created_at");

ALTER TABLE "user_notifications"
  ADD CONSTRAINT "user_notifications_recipient_id_fkey"
  FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_notifications"
  ADD CONSTRAINT "user_notifications_source_event_id_fkey"
  FOREIGN KEY ("source_event_id") REFERENCES "class_narrative_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_notifications"
  ADD CONSTRAINT "user_notifications_class_id_fkey"
  FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
