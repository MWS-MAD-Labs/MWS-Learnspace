-- CreateEnum
CREATE TYPE "TeacherRole" AS ENUM ('HOMEROOM', 'SUPPORTING_HOMEROOM', 'SUBJECT_TEACHER');

-- CreateEnum
CREATE TYPE "WorkforceMemberType" AS ENUM ('EMPLOYEE', 'INTERN');

-- CreateTable
CREATE TABLE "units" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "grades" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "unit_id" UUID,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "grades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classes" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "grade_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "class_additional_grades" (
    "class_id" UUID NOT NULL,
    "grade_id" UUID NOT NULL,

    CONSTRAINT "class_additional_grades_pkey" PRIMARY KEY ("class_id","grade_id")
);

-- CreateTable
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "name_key" VARCHAR(100) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teaching_assignments" (
    "id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "role" "TeacherRole" NOT NULL,
    "subject_id" UUID,
    "member_type" "WorkforceMemberType" NOT NULL,
    "member_central_id" VARCHAR(64) NOT NULL,
    "member_email" VARCHAR(100) NOT NULL,
    "member_name" VARCHAR(150) NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teaching_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "units_central_id_key" ON "units"("central_id");

-- CreateIndex
CREATE UNIQUE INDEX "grades_central_id_key" ON "grades"("central_id");

-- CreateIndex
CREATE UNIQUE INDEX "classes_central_id_key" ON "classes"("central_id");

-- CreateIndex
CREATE INDEX "classes_is_active_idx" ON "classes"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "subjects_name_key_key" ON "subjects"("name_key");

-- CreateIndex
CREATE INDEX "teaching_assignments_member_email_idx" ON "teaching_assignments"("member_email");

-- CreateIndex
CREATE INDEX "teaching_assignments_class_id_idx" ON "teaching_assignments"("class_id");

-- AddForeignKey
ALTER TABLE "grades" ADD CONSTRAINT "grades_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_additional_grades" ADD CONSTRAINT "class_additional_grades_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_additional_grades" ADD CONSTRAINT "class_additional_grades_grade_id_fkey" FOREIGN KEY ("grade_id") REFERENCES "grades"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
