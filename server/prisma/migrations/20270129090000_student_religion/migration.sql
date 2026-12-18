-- CreateEnum
CREATE TYPE "Religion" AS ENUM ('ISLAM', 'PROTESTANTISM', 'CATHOLICISM', 'HINDUISM', 'BUDDHISM', 'CONFUCIANISM', 'OTHER');

-- AlterTable
ALTER TABLE "students" ADD COLUMN "religion" "Religion",
ADD COLUMN "religion_other" VARCHAR(50);

-- AlterTable
ALTER TABLE "subjects" ADD COLUMN "by_religion" BOOLEAN NOT NULL DEFAULT false;
