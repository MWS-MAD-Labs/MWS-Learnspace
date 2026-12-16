-- The Mid Semester and the Semester reports of a class each get their own chain of review phases; a phase is named by its place, not by hand.
ALTER TYPE "ReviewKind" RENAME VALUE 'CLASS_PERIOD' TO 'CLASS_MID_SEMESTER';
ALTER TYPE "ReviewKind" ADD VALUE 'CLASS_SEMESTER';
ALTER TABLE "unit_review_phases" DROP COLUMN "name";
