-- One learning focus for the month now holds the general paragraph and a paragraph for each subject.
ALTER TABLE "class_narratives" ALTER COLUMN "focus_general" TYPE VARCHAR(8000);
ALTER TABLE "class_reports" ALTER COLUMN "focus_general" TYPE VARCHAR(8000);
