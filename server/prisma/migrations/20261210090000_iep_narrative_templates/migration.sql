-- The words the coordinator keeps for each score of an IEP, to put into the narrative of a month or a semester and then change for a student.
CREATE TABLE "iep_narrative_templates" (
    "id" UUID NOT NULL,
    "score" INTEGER NOT NULL,
    "title" VARCHAR(100) NOT NULL,
    "title_key" VARCHAR(100) NOT NULL,
    "text" VARCHAR(1500) NOT NULL,
    "position" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_narrative_templates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_narrative_templates_score_title_key_key" ON "iep_narrative_templates"("score", "title_key");
CREATE INDEX "iep_narrative_templates_score_is_active_position_idx" ON "iep_narrative_templates"("score", "is_active", "position");

ALTER TABLE "iep_narrative_templates" ADD CONSTRAINT "iep_narrative_templates_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
