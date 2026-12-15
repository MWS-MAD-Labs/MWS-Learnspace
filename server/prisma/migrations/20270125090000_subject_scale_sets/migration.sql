-- The names of the levels of each subject scale (Beginner, Exploring), per unit. A unit without a row uses the default three of the scale.
CREATE TABLE "subject_scale_sets" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "scale" "ReportScale" NOT NULL,
    "levels" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subject_scale_sets_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subject_scale_sets_unit_id_scale_key" ON "subject_scale_sets"("unit_id", "scale");

ALTER TABLE "subject_scale_sets" ADD CONSTRAINT "subject_scale_sets_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The names of the levels of the subject scales a narrative was approved with: kept, so a later change by the unit does not rename them. Null while it is written.
ALTER TABLE "class_narratives" ADD COLUMN "subject_scales" JSONB;
