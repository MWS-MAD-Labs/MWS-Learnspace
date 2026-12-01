-- A subject held by the homeroom teachers of a class, and the grades whose subjects Central lists.
ALTER TABLE "subjects" ADD COLUMN "homeroom_held" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "grades" ADD COLUMN "subjects_central_at" TIMESTAMP(3);
