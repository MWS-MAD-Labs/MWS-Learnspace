-- The phases of a unit are kept per version, each used from its month until a later one.
ALTER TABLE "unit_review_phases" ADD COLUMN "effective_from" DATE NOT NULL DEFAULT '2000-01-01'::date;

DROP INDEX "unit_review_phases_unit_id_kind_position_key";

CREATE UNIQUE INDEX "unit_review_phases_unit_id_kind_effective_from_position_key" ON "unit_review_phases"("unit_id", "kind", "effective_from", "position");
