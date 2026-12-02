-- CreateEnum
CREATE TYPE "ClassNarrativeStatus" AS ENUM ('DRAFT', 'EDITOR_REVIEW', 'REVISION_REQUESTED', 'APPROVED');

-- CreateEnum
CREATE TYPE "ClassNarrativeDecision" AS ENUM ('SUBMITTED', 'APPROVED', 'REVISION_REQUESTED');

-- CreateTable
CREATE TABLE "class_narratives" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "kind" "ClassReportKind" NOT NULL DEFAULT 'MONTHLY',
    "month" DATE NOT NULL,
    "semester_id" UUID,
    "status" "ClassNarrativeStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_narratives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_narrative_subjects" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "focus" VARCHAR(4000) NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,

    CONSTRAINT "class_narrative_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_narrative_groups" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "level" INTEGER NOT NULL,
    "is_rest" BOOLEAN NOT NULL DEFAULT false,
    "texts" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_by_id" UUID,

    CONSTRAINT "class_narrative_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_narrative_members" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "group_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,

    CONSTRAINT "class_narrative_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_narrative_reviews" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "decision" "ClassNarrativeDecision" NOT NULL,
    "comment" VARCHAR(2000) NOT NULL DEFAULT '',
    "narrative_version" INTEGER NOT NULL,
    "actor_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_narrative_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_report_custom_edits" (
    "id" UUID NOT NULL,
    "student_report_id" UUID NOT NULL,
    "subject_key" VARCHAR(40) NOT NULL DEFAULT '',
    "field" VARCHAR(40) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "edited_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "class_report_custom_edits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "class_narratives_class_id_kind_month_key" ON "class_narratives"("class_id", "kind", "month");

-- CreateIndex
CREATE UNIQUE INDEX "class_narrative_subjects_narrative_id_subject_id_key" ON "class_narrative_subjects"("narrative_id", "subject_id");

-- CreateIndex
CREATE UNIQUE INDEX "class_narrative_groups_narrative_id_subject_id_level_key" ON "class_narrative_groups"("narrative_id", "subject_id", "level");

-- CreateIndex
CREATE UNIQUE INDEX "class_narrative_members_narrative_id_subject_id_student_id_key" ON "class_narrative_members"("narrative_id", "subject_id", "student_id");

-- CreateIndex
CREATE INDEX "class_narrative_reviews_narrative_id_created_at_idx" ON "class_narrative_reviews"("narrative_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "class_report_custom_edits_student_report_id_subject_key_fie_key" ON "class_report_custom_edits"("student_report_id", "subject_key", "field");

-- AddForeignKey
ALTER TABLE "class_narratives" ADD CONSTRAINT "class_narratives_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narratives" ADD CONSTRAINT "class_narratives_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narratives" ADD CONSTRAINT "class_narratives_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_subjects" ADD CONSTRAINT "class_narrative_subjects_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "class_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_subjects" ADD CONSTRAINT "class_narrative_subjects_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_subjects" ADD CONSTRAINT "class_narrative_subjects_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_groups" ADD CONSTRAINT "class_narrative_groups_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "class_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_groups" ADD CONSTRAINT "class_narrative_groups_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_groups" ADD CONSTRAINT "class_narrative_groups_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_members" ADD CONSTRAINT "class_narrative_members_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "class_narrative_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_members" ADD CONSTRAINT "class_narrative_members_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_members" ADD CONSTRAINT "class_narrative_members_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_reviews" ADD CONSTRAINT "class_narrative_reviews_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "class_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_narrative_reviews" ADD CONSTRAINT "class_narrative_reviews_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_report_custom_edits" ADD CONSTRAINT "class_report_custom_edits_student_report_id_fkey" FOREIGN KEY ("student_report_id") REFERENCES "student_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_report_custom_edits" ADD CONSTRAINT "class_report_custom_edits_edited_by_id_fkey" FOREIGN KEY ("edited_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
