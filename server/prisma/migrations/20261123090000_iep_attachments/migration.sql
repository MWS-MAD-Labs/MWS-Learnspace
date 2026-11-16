-- Private files a teacher adds to the evidence of a week.
ALTER TYPE "IepAction" ADD VALUE 'ATTACHMENT_ADDED';
ALTER TYPE "IepAction" ADD VALUE 'ATTACHMENT_REMOVED';

CREATE TYPE "IepAttachmentType" AS ENUM ('JPEG', 'PNG', 'WEBP', 'PDF');

CREATE TABLE "iep_attachments" (
    "id" UUID NOT NULL,
    "evidence_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "content_type" "IepAttachmentType" NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "checksum_sha256" CHAR(64) NOT NULL,
    "storage_key" VARCHAR(120) NOT NULL,
    "consent_confirmed" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "iep_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_attachments_storage_key_key" ON "iep_attachments"("storage_key");
CREATE INDEX "iep_attachments_evidence_id_created_at_idx" ON "iep_attachments"("evidence_id", "created_at");

ALTER TABLE "iep_attachments" ADD CONSTRAINT "iep_attachments_evidence_id_fkey" FOREIGN KEY ("evidence_id") REFERENCES "iep_weekly_evidence"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iep_attachments" ADD CONSTRAINT "iep_attachments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iep_attachments" ADD CONSTRAINT "iep_attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
