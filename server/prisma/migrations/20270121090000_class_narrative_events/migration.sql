-- The events of the school year in a Mid Semester or Semester narrative (Independence Day), each one text for every student.
CREATE TABLE "class_narrative_events" (
    "id" UUID NOT NULL,
    "narrative_id" UUID NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "text" VARCHAR(4000) NOT NULL DEFAULT '',
    "position" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "done_at" TIMESTAMP(3),
    "updated_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_narrative_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "class_narrative_events_narrative_id_idx" ON "class_narrative_events"("narrative_id");

ALTER TABLE "class_narrative_events" ADD CONSTRAINT "class_narrative_events_narrative_id_fkey" FOREIGN KEY ("narrative_id") REFERENCES "class_narratives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
