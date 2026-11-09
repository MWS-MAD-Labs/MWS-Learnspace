-- CreateEnum
CREATE TYPE "IepPublicationStatus" AS ENUM ('PUBLISHED', 'SUPERSEDED');

-- CreateTable
CREATE TABLE "iep_report_publications" (
    "id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "report_version_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "status" "IepPublicationStatus" NOT NULL DEFAULT 'PUBLISHED',
    "snapshot" JSONB NOT NULL,
    "published_by_id" UUID NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "superseded_at" TIMESTAMP(3),

    CONSTRAINT "iep_report_publications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "iep_report_acknowledgments" (
    "id" UUID NOT NULL,
    "publication_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_report_acknowledgments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iep_report_publications_report_version_id_key" ON "iep_report_publications"("report_version_id");

-- CreateIndex
CREATE INDEX "iep_report_publications_report_id_status_idx" ON "iep_report_publications"("report_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "iep_report_publications_report_id_number_key" ON "iep_report_publications"("report_id", "number");

-- CreateIndex
CREATE UNIQUE INDEX "iep_report_acknowledgments_publication_id_guardian_id_key" ON "iep_report_acknowledgments"("publication_id", "guardian_id");

-- AddForeignKey
ALTER TABLE "iep_report_publications" ADD CONSTRAINT "iep_report_publications_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "iep_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_publications" ADD CONSTRAINT "iep_report_publications_report_version_id_fkey" FOREIGN KEY ("report_version_id") REFERENCES "iep_report_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_publications" ADD CONSTRAINT "iep_report_publications_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_acknowledgments" ADD CONSTRAINT "iep_report_acknowledgments_publication_id_fkey" FOREIGN KEY ("publication_id") REFERENCES "iep_report_publications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iep_report_acknowledgments" ADD CONSTRAINT "iep_report_acknowledgments_guardian_id_fkey" FOREIGN KEY ("guardian_id") REFERENCES "guardians"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

