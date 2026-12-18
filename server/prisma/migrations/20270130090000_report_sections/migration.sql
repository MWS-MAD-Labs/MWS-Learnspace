-- AlterTable
ALTER TABLE "subjects" ADD COLUMN "own" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "class_report_subjects" ADD COLUMN "position" INTEGER;

-- CreateTable
CREATE TABLE "report_sections" (
    "id" UUID NOT NULL,
    "grade_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "report_sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_section_subjects" (
    "section_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,

    CONSTRAINT "report_section_subjects_pkey" PRIMARY KEY ("section_id","subject_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_sections_subject_id_key" ON "report_sections"("subject_id");

-- CreateIndex
CREATE INDEX "report_sections_grade_id_position_idx" ON "report_sections"("grade_id", "position");

-- CreateIndex
CREATE INDEX "report_section_subjects_subject_id_idx" ON "report_section_subjects"("subject_id");

-- AddForeignKey
ALTER TABLE "report_sections" ADD CONSTRAINT "report_sections_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_sections" ADD CONSTRAINT "report_sections_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_section_subjects" ADD CONSTRAINT "report_section_subjects_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "report_sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_section_subjects" ADD CONSTRAINT "report_section_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
