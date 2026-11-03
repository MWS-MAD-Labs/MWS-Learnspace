-- Students are a copy of Central. Rows without email and gender are dropped; the next student sync fills the table again.
DELETE FROM "students";

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "SupportRole" AS ENUM ('SPECIAL_ED');

-- AlterTable
ALTER TABLE "students" ADD COLUMN     "email" VARCHAR(100) NOT NULL,
ADD COLUMN     "gender" "Gender" NOT NULL;

-- CreateTable
CREATE TABLE "student_supports" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "role" "SupportRole" NOT NULL,
    "member_type" "WorkforceMemberType" NOT NULL,
    "member_central_id" VARCHAR(64) NOT NULL,
    "member_person_id" VARCHAR(64) NOT NULL,
    "member_email" VARCHAR(100) NOT NULL,
    "member_name" VARCHAR(150) NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_supports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "student_supports_member_person_id_idx" ON "student_supports"("member_person_id");

-- CreateIndex
CREATE INDEX "student_supports_student_id_idx" ON "student_supports"("student_id");

-- AddForeignKey
ALTER TABLE "student_supports" ADD CONSTRAINT "student_supports_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;
