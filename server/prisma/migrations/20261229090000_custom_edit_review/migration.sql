-- AlterTable
ALTER TABLE "class_report_custom_edits" ADD COLUMN     "reviewed_at" TIMESTAMP(3),
ADD COLUMN     "reviewed_by_id" UUID;

-- AddForeignKey
ALTER TABLE "class_report_custom_edits" ADD CONSTRAINT "class_report_custom_edits_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
