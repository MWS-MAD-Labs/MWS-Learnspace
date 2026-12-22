-- Plan IEP: each section is marked done by the SE teacher; the last required one sends the IEP to the coordinator.
ALTER TYPE "IepProgramAction" ADD VALUE 'SECTION_DONE';
ALTER TYPE "IepProgramAction" ADD VALUE 'SECTION_REOPENED';

CREATE TYPE "IepProgramSection" AS ENUM ('IDENTITY', 'TEAM', 'PERFORMANCE', 'SERVICES', 'GOALS', 'SCHEDULE', 'MEASURES', 'HOME', 'CONSENT');

ALTER TABLE "iep_programs" ADD COLUMN "done_sections" "IepProgramSection"[] NOT NULL DEFAULT ARRAY[]::"IepProgramSection"[];
