-- The names of the levels of the narrative of each kind of report, per unit. A unit without a row uses Exploring, Emerging, Thriving.
CREATE TABLE "report_scale_sets" (
    "id" UUID NOT NULL,
    "unit_id" UUID NOT NULL,
    "kind" "ClassReportKind" NOT NULL,
    "levels" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_scale_sets_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "report_scale_sets_unit_id_kind_key" ON "report_scale_sets"("unit_id", "kind");

ALTER TABLE "report_scale_sets" ADD CONSTRAINT "report_scale_sets_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
