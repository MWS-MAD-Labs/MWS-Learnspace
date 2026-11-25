-- The email that tells a guardian address a report is waiting: sent, failed, or left for the day the portal opens.
CREATE TYPE "IepNoticeState" AS ENUM ('SENT', 'FAILED', 'SKIPPED');

CREATE TABLE "iep_report_notices" (
    "id" UUID NOT NULL,
    "publication_id" UUID NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "state" "IepNoticeState" NOT NULL,
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_report_notices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_report_notices_publication_id_email_key" ON "iep_report_notices"("publication_id", "email");

ALTER TABLE "iep_report_notices" ADD CONSTRAINT "iep_report_notices_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "iep_report_publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
