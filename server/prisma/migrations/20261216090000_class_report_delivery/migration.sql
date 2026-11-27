-- The delivery of an approved monthly report of a class to the guardians: when it is sent, what each guardian reads, and what became of each mail.
CREATE TYPE "ClassReportDeliveryState" AS ENUM ('SCHEDULED', 'SENT', 'FAILED');

ALTER TABLE "class_reports" ADD COLUMN "delivery_state" "ClassReportDeliveryState", ADD COLUMN "send_on" DATE, ADD COLUMN "delivery_note" VARCHAR(300);
CREATE INDEX "class_reports_delivery_state_send_on_idx" ON "class_reports"("delivery_state", "send_on");

CREATE TABLE "class_report_publications" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "IepPublicationStatus" NOT NULL DEFAULT 'PUBLISHED',
    "snapshot" JSONB NOT NULL,
    "published_by_id" UUID NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "superseded_at" TIMESTAMP(3),

    CONSTRAINT "class_report_publications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_report_publications_report_id_student_id_number_key" ON "class_report_publications"("report_id", "student_id", "number");
CREATE INDEX "class_report_publications_student_id_status_idx" ON "class_report_publications"("student_id", "status");

CREATE TABLE "class_report_notices" (
    "id" UUID NOT NULL,
    "publication_id" UUID NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "state" "IepNoticeState" NOT NULL,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_report_notices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_report_notices_publication_id_email_key" ON "class_report_notices"("publication_id", "email");

CREATE TABLE "class_report_acknowledgments" (
    "id" UUID NOT NULL,
    "publication_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_report_acknowledgments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_report_acknowledgments_publication_id_guardian_id_key" ON "class_report_acknowledgments"("publication_id", "guardian_id");

ALTER TABLE "class_report_publications" ADD CONSTRAINT "class_report_publications_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "class_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_report_publications" ADD CONSTRAINT "class_report_publications_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_report_publications" ADD CONSTRAINT "class_report_publications_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "class_report_notices" ADD CONSTRAINT "class_report_notices_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "class_report_publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_report_acknowledgments" ADD CONSTRAINT "class_report_acknowledgments_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "class_report_publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_report_acknowledgments" ADD CONSTRAINT "class_report_acknowledgments_guardian_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "guardians"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
