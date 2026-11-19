-- CreateEnum
CREATE TYPE "MtssProgressMode" AS ENUM ('QUANTITATIVE', 'QUALITATIVE');

-- CreateEnum
CREATE TYPE "MtssDirection" AS ENUM ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER');

-- CreateEnum
CREATE TYPE "MtssCriterion" AS ENUM ('TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS', 'CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MtssAction" ADD VALUE 'FOCUS_AREA_CREATED';
ALTER TYPE "MtssAction" ADD VALUE 'FOCUS_AREA_EDITED';
ALTER TYPE "MtssAction" ADD VALUE 'FOCUS_AREA_ACTIVE_CHANGED';
ALTER TYPE "MtssAction" ADD VALUE 'GOAL_TEMPLATE_CREATED';
ALTER TYPE "MtssAction" ADD VALUE 'GOAL_TEMPLATE_EDITED';
ALTER TYPE "MtssAction" ADD VALUE 'GOAL_TEMPLATE_ACTIVE_CHANGED';

-- AlterTable
ALTER TABLE "teaching_assignments" ADD COLUMN     "member_job_position" VARCHAR(100);

-- AlterTable
ALTER TABLE "mtss_changes" ADD COLUMN     "focus_area_id" UUID,
ADD COLUMN     "goal_template_id" UUID;

-- CreateTable
CREATE TABLE "mtss_focus_areas" (
    "id" UUID NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "name_key" VARCHAR(60) NOT NULL,
    "is_universal" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_focus_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mtss_focus_area_rules" (
    "id" UUID NOT NULL,
    "focus_area_id" UUID NOT NULL,
    "subject_key" VARCHAR(100),
    "job_position_key" VARCHAR(100),
    "role" "TeacherRole",

    CONSTRAINT "mtss_focus_area_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mtss_strategy_focus_areas" (
    "strategy_id" UUID NOT NULL,
    "focus_area_id" UUID NOT NULL,

    CONSTRAINT "mtss_strategy_focus_areas_pkey" PRIMARY KEY ("strategy_id","focus_area_id")
);

-- CreateTable
CREATE TABLE "mtss_goal_templates" (
    "id" UUID NOT NULL,
    "focus_area_id" UUID NOT NULL,
    "tiers" "MtssTier"[],
    "title" VARCHAR(100) NOT NULL,
    "title_key" VARCHAR(100) NOT NULL,
    "mode" "MtssProgressMode" NOT NULL,
    "unit" VARCHAR(30),
    "direction" "MtssDirection",
    "criteria" "MtssCriterion"[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mtss_goal_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mtss_focus_areas_name_key_key" ON "mtss_focus_areas"("name_key");

-- CreateIndex
CREATE INDEX "mtss_focus_areas_is_active_idx" ON "mtss_focus_areas"("is_active");

-- CreateIndex
CREATE INDEX "mtss_focus_area_rules_focus_area_id_idx" ON "mtss_focus_area_rules"("focus_area_id");

-- CreateIndex
CREATE INDEX "mtss_strategy_focus_areas_focus_area_id_idx" ON "mtss_strategy_focus_areas"("focus_area_id");

-- CreateIndex
CREATE INDEX "mtss_goal_templates_is_active_idx" ON "mtss_goal_templates"("is_active");

-- CreateIndex
CREATE UNIQUE INDEX "mtss_goal_templates_focus_area_id_title_key_key" ON "mtss_goal_templates"("focus_area_id", "title_key");

-- CreateIndex
CREATE INDEX "mtss_changes_focus_area_id_created_at_idx" ON "mtss_changes"("focus_area_id", "created_at");

-- CreateIndex
CREATE INDEX "mtss_changes_goal_template_id_created_at_idx" ON "mtss_changes"("goal_template_id", "created_at");

-- AddForeignKey
ALTER TABLE "mtss_changes" ADD CONSTRAINT "mtss_changes_focus_area_id_fkey" FOREIGN KEY ("focus_area_id") REFERENCES "mtss_focus_areas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_changes" ADD CONSTRAINT "mtss_changes_goal_template_id_fkey" FOREIGN KEY ("goal_template_id") REFERENCES "mtss_goal_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_focus_areas" ADD CONSTRAINT "mtss_focus_areas_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_focus_area_rules" ADD CONSTRAINT "mtss_focus_area_rules_focus_area_id_fkey" FOREIGN KEY ("focus_area_id") REFERENCES "mtss_focus_areas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_strategy_focus_areas" ADD CONSTRAINT "mtss_strategy_focus_areas_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "mtss_strategies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_strategy_focus_areas" ADD CONSTRAINT "mtss_strategy_focus_areas_focus_area_id_fkey" FOREIGN KEY ("focus_area_id") REFERENCES "mtss_focus_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_goal_templates" ADD CONSTRAINT "mtss_goal_templates_focus_area_id_fkey" FOREIGN KEY ("focus_area_id") REFERENCES "mtss_focus_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mtss_goal_templates" ADD CONSTRAINT "mtss_goal_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- The focus areas that come with the system, with no author, and who may make an intervention for each. Administrators edit them and add more.
INSERT INTO "mtss_focus_areas" ("id", "name", "name_key", "is_universal", "updated_at") VALUES
  (gen_random_uuid(), 'Literacy', 'literacy', false, now()),
  (gen_random_uuid(), 'Mathematics', 'mathematics', false, now()),
  (gen_random_uuid(), 'Indonesian', 'indonesian', false, now()),
  (gen_random_uuid(), 'English', 'english', false, now()),
  (gen_random_uuid(), 'Behavior', 'behavior', false, now()),
  (gen_random_uuid(), 'SEL', 'sel', false, now()),
  (gen_random_uuid(), 'Attendance', 'attendance', false, now()),
  (gen_random_uuid(), 'Universal Support', 'universal support', true, now()),
  (gen_random_uuid(), 'Other', 'other', false, now());

INSERT INTO "mtss_focus_area_rules" ("id", "focus_area_id", "subject_key", "role")
SELECT gen_random_uuid(), f."id", r."subject_key", r."role"::"TeacherRole" FROM (VALUES
  ('mathematics', 'mathematics', NULL),
  ('mathematics', 'matematika', NULL),
  ('mathematics', 'math', NULL),
  ('indonesian', 'bahasa indonesia', NULL),
  ('indonesian', 'indonesian', NULL),
  ('indonesian', 'bahasa indonesia (indonesian)', NULL),
  ('english', 'english', NULL),
  ('english', 'bahasa inggris', NULL),
  ('literacy', NULL, 'HOMEROOM'),
  ('literacy', NULL, 'SUPPORTING_HOMEROOM'),
  ('behavior', NULL, 'HOMEROOM'),
  ('behavior', NULL, 'SUPPORTING_HOMEROOM'),
  ('sel', NULL, 'HOMEROOM'),
  ('sel', NULL, 'SUPPORTING_HOMEROOM'),
  ('attendance', NULL, 'HOMEROOM'),
  ('attendance', NULL, 'SUPPORTING_HOMEROOM'),
  ('universal support', NULL, 'HOMEROOM'),
  ('universal support', NULL, 'SUPPORTING_HOMEROOM')
) AS r("area_key", "subject_key", "role") JOIN "mtss_focus_areas" f ON f."name_key" = r."area_key";

-- The areas of each strategy become links to the focus areas of the same name.
INSERT INTO "mtss_strategy_focus_areas" ("strategy_id", "focus_area_id")
SELECT s."id", f."id" FROM "mtss_strategies" s CROSS JOIN LATERAL unnest(s."areas") AS a("area")
JOIN "mtss_focus_areas" f ON f."name_key" = CASE a."area"::text
  WHEN 'LITERACY' THEN 'literacy'
  WHEN 'MATHEMATICS' THEN 'mathematics'
  WHEN 'INDONESIAN' THEN 'indonesian'
  WHEN 'ENGLISH' THEN 'english'
  WHEN 'BEHAVIOR' THEN 'behavior'
  WHEN 'SEL' THEN 'sel'
  WHEN 'ATTENDANCE' THEN 'attendance'
  WHEN 'OTHER' THEN 'other'
END;

ALTER TABLE "mtss_strategies" DROP COLUMN "areas";

-- The goals that come with the system, with no author. Administrators add and edit more.
INSERT INTO "mtss_goal_templates" ("id", "focus_area_id", "tiers", "title", "title_key", "mode", "unit", "direction", "criteria", "updated_at")
SELECT gen_random_uuid(), f."id", g."tiers", g."title", g."title_key", g."mode"::"MtssProgressMode", g."unit", g."direction"::"MtssDirection", g."criteria", now() FROM (VALUES
  ('literacy', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Reading Fluency', 'reading fluency', 'QUANTITATIVE', 'words per minute', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('literacy', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Reading Comprehension', 'reading comprehension', 'QUANTITATIVE', '% correct', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('literacy', ARRAY['TIER_2', 'TIER_3']::"MtssTier"[], 'Decoding Accuracy', 'decoding accuracy', 'QUANTITATIVE', '% words read correctly', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('indonesian', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Reading Fluency in Bahasa Indonesia', 'reading fluency in bahasa indonesia', 'QUANTITATIVE', 'words per minute', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('indonesian', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Reading Comprehension in Bahasa Indonesia', 'reading comprehension in bahasa indonesia', 'QUANTITATIVE', '% correct', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('indonesian', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Writing Quality in Bahasa Indonesia', 'writing quality in bahasa indonesia', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('english', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Reading Fluency in English', 'reading fluency in english', 'QUANTITATIVE', 'words per minute', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('english', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Vocabulary Mastery', 'vocabulary mastery', 'QUANTITATIVE', '% words mastered', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('english', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Writing Quality in English', 'writing quality in english', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('english', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Speaking Confidence', 'speaking confidence', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('mathematics', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Computation Accuracy', 'computation accuracy', 'QUANTITATIVE', '% correct', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('mathematics', ARRAY['TIER_2', 'TIER_3']::"MtssTier"[], 'Math Fact Fluency', 'math fact fluency', 'QUANTITATIVE', 'facts per minute', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('mathematics', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Problem Solving', 'problem solving', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('mathematics', ARRAY['TIER_1', 'TIER_2']::"MtssTier"[], 'Number Sense', 'number sense', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('behavior', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'On-Task Behavior', 'on-task behavior', 'QUANTITATIVE', '% of observed intervals', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('behavior', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Behavior Incidents Per Week', 'behavior incidents per week', 'QUANTITATIVE', 'incidents per week', 'LOWER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('behavior', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Following Directions', 'following directions', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('behavior', ARRAY['TIER_1']::"MtssTier"[], 'Classroom Routines', 'classroom routines', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('sel', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Self-Regulation', 'self-regulation', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('sel', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Peer Interaction', 'peer interaction', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('sel', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Emotional Expression', 'emotional expression', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('attendance', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Attendance Rate', 'attendance rate', 'QUANTITATIVE', '% of school days', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('attendance', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Late Arrivals Per Month', 'late arrivals per month', 'QUANTITATIVE', 'arrivals per month', 'LOWER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('universal support', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Class Participation', 'class participation', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('universal support', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Task Completion', 'task completion', 'QUANTITATIVE', '% of assigned tasks', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[]),
  ('universal support', ARRAY['TIER_1']::"MtssTier"[], 'Learning Routines', 'learning routines', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('other', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Subject Engagement', 'subject engagement', 'QUALITATIVE', NULL, NULL, ARRAY['CONSISTENT_TWICE_IN_ROW', 'CONSISTENT_THREE_IN_ROW']::"MtssCriterion"[]),
  ('other', ARRAY['TIER_1', 'TIER_2', 'TIER_3']::"MtssTier"[], 'Task Completion in the Subject', 'task completion in the subject', 'QUANTITATIVE', '% of assigned tasks', 'HIGHER_IS_BETTER', ARRAY['TARGET_ONCE', 'TARGET_TWICE_IN_ROW', 'TARGET_THREE_IN_ROW', 'TARGET_HELD_TWO_WEEKS']::"MtssCriterion"[])
) AS g("area_key", "tiers", "title", "title_key", "mode", "unit", "direction", "criteria") JOIN "mtss_focus_areas" f ON f."name_key" = g."area_key";
