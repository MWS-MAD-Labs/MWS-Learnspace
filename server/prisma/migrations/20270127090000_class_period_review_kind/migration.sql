-- The Mid Semester and Semester reports of a class get their own chain of review phases, apart from the monthly report; a phase may be named.
ALTER TYPE "ReviewKind" ADD VALUE 'CLASS_PERIOD';
ALTER TABLE "unit_review_phases" ADD COLUMN "name" VARCHAR(40);
