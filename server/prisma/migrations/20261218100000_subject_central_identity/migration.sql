-- A subject can be known by the id Central gives it, and a subject merged into another is remembered as an alias.
ALTER TABLE "subjects" ADD COLUMN "central_id" VARCHAR(64);
CREATE UNIQUE INDEX "subjects_central_id_key" ON "subjects"("central_id");

CREATE TABLE "subject_aliases" (
    "id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "name_key" VARCHAR(100),
    "central_id" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subject_aliases_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subject_aliases_name_key_key" ON "subject_aliases"("name_key");
CREATE UNIQUE INDEX "subject_aliases_central_id_key" ON "subject_aliases"("central_id");
CREATE INDEX "subject_aliases_subject_id_idx" ON "subject_aliases"("subject_id");
ALTER TABLE "subject_aliases" ADD CONSTRAINT "subject_aliases_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
