-- The words a teacher keeps for each level of the class monthly report, to put into what is written of a student in a subject.
CREATE TABLE "class_report_texts" (
    "id" UUID NOT NULL,
    "level" INTEGER NOT NULL,
    "text" VARCHAR(1500) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "owner_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "class_report_texts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "class_report_texts_owner_id_level_key" ON "class_report_texts"("owner_id", "level");
ALTER TABLE "class_report_texts" ADD CONSTRAINT "class_report_texts_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
