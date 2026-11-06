CREATE TYPE "SpecialNeedType" AS ENUM (
  'LEARNING',
  'COGNITIVE',
  'COMMUNICATION',
  'SOCIAL_EMOTIONAL',
  'PHYSICAL',
  'SENSORY',
  'OTHER'
);

ALTER TABLE "students"
ADD COLUMN "special_need_types" "SpecialNeedType"[] NOT NULL DEFAULT ARRAY[]::"SpecialNeedType"[],
ADD COLUMN "classroom_accommodations" VARCHAR(1000);
