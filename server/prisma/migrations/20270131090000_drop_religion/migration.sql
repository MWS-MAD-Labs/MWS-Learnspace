-- Religion is an ordinary subject again: the religion of the students and By Religion are not kept.
-- AlterTable
ALTER TABLE "students" DROP COLUMN "religion",
DROP COLUMN "religion_other";

-- AlterTable
ALTER TABLE "subjects" DROP COLUMN "by_religion";

-- DropEnum
DROP TYPE "Religion";
