-- The review of the monthly report of a class: the coordinator and then the principal, with a trail of what each decided.
ALTER TYPE "ClassReportStatus" RENAME VALUE 'IN_REVIEW' TO 'COORDINATOR_REVIEW';
ALTER TYPE "ClassReportStatus" ADD VALUE 'REVISION_REQUESTED';
ALTER TYPE "ClassReportStatus" ADD VALUE 'DIRECTOR_REVIEW';

CREATE TYPE "ClassReportDecision" AS ENUM ('SUBMITTED', 'COORDINATOR_APPROVED', 'COORDINATOR_REVISION_REQUESTED', 'DIRECTOR_APPROVED', 'DIRECTOR_REVISION_REQUESTED');

CREATE TABLE "class_report_reviews" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "decision" "ClassReportDecision" NOT NULL,
    "comment" VARCHAR(2000) NOT NULL DEFAULT '',
    "report_version" INTEGER NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_report_reviews_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "class_report_reviews_report_id_created_at_idx" ON "class_report_reviews"("report_id", "created_at");

ALTER TABLE "class_report_reviews" ADD CONSTRAINT "class_report_reviews_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "class_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "class_report_reviews" ADD CONSTRAINT "class_report_reviews_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
