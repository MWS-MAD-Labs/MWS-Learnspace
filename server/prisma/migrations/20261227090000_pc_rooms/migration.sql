-- CreateEnum
CREATE TYPE "PcDay" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY');

-- CreateEnum
CREATE TYPE "PcMentorStatus" AS ENUM ('ACTIVE', 'SCHEDULED', 'ENDED');

-- CreateEnum
CREATE TYPE "PcPlacementStatus" AS ENUM ('ACTIVE', 'SCHEDULED', 'EXPIRED', 'ENDED');

-- AlterTable
ALTER TABLE "iep_weekly_evidence" ALTER COLUMN "home_school_points" DROP DEFAULT;

-- AlterTable
ALTER TABLE "students" ALTER COLUMN "special_need_types" DROP DEFAULT;

-- CreateTable
CREATE TABLE "pc_rooms" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "activity_id" VARCHAR(64) NOT NULL,
    "activity_name" VARCHAR(100) NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "day" "PcDay" NOT NULL,
    "period_semester_id" VARCHAR(64),
    "period_half" INTEGER,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pc_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pc_room_mentors" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "room_id" UUID NOT NULL,
    "status" "PcMentorStatus" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "member_type" "WorkforceMemberType" NOT NULL,
    "member_central_id" VARCHAR(64) NOT NULL,
    "member_person_id" VARCHAR(64) NOT NULL,
    "member_email" VARCHAR(100) NOT NULL,
    "member_name" VARCHAR(150) NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pc_room_mentors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pc_placements" (
    "id" UUID NOT NULL,
    "central_id" VARCHAR(64) NOT NULL,
    "room_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "PcPlacementStatus" NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "expires_at" DATE,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pc_placements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pc_rooms_central_id_key" ON "pc_rooms"("central_id");

-- CreateIndex
CREATE INDEX "pc_rooms_academic_year_id_is_active_idx" ON "pc_rooms"("academic_year_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "pc_room_mentors_central_id_key" ON "pc_room_mentors"("central_id");

-- CreateIndex
CREATE INDEX "pc_room_mentors_room_id_idx" ON "pc_room_mentors"("room_id");

-- CreateIndex
CREATE INDEX "pc_room_mentors_member_person_id_idx" ON "pc_room_mentors"("member_person_id");

-- CreateIndex
CREATE UNIQUE INDEX "pc_placements_central_id_key" ON "pc_placements"("central_id");

-- CreateIndex
CREATE INDEX "pc_placements_room_id_idx" ON "pc_placements"("room_id");

-- CreateIndex
CREATE INDEX "pc_placements_student_id_idx" ON "pc_placements"("student_id");

-- AddForeignKey
ALTER TABLE "pc_rooms" ADD CONSTRAINT "pc_rooms_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pc_room_mentors" ADD CONSTRAINT "pc_room_mentors_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "pc_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pc_placements" ADD CONSTRAINT "pc_placements_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "pc_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pc_placements" ADD CONSTRAINT "pc_placements_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "class_report_texts_owner_id_kind_field_level_subject_key_grade_" RENAME TO "class_report_texts_owner_id_kind_field_level_subject_key_gr_key";
