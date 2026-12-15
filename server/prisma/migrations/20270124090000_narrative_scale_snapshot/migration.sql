-- The names of the levels a narrative was approved with: kept, so a later change of the scale of the unit does not rename them. Null while it is written.
ALTER TABLE "class_narratives" ADD COLUMN "scale" JSONB;
