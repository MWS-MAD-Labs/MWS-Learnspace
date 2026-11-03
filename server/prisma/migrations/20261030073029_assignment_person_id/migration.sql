-- Assignments are a copy of Central. Rows without a person id are dropped; the next class sync fills the table again.
DELETE FROM "teaching_assignments";

-- DropIndex
DROP INDEX "teaching_assignments_member_email_idx";

-- AlterTable
ALTER TABLE "teaching_assignments" ADD COLUMN     "member_person_id" VARCHAR(64) NOT NULL,
ADD COLUMN     "updated_at" TIMESTAMP(3) NOT NULL;

-- CreateIndex
CREATE INDEX "teaching_assignments_member_person_id_idx" ON "teaching_assignments"("member_person_id");
