-- CreateEnum
CREATE TYPE "ObservationType" AS ENUM ('FEDC');

-- CreateEnum
CREATE TYPE "ObservationStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FedcRating" AS ENUM ('ALWAYS', 'SOMETIMES', 'NEVER', 'WITH_ASSISTANCE');

-- CreateEnum
CREATE TYPE "ObservationAction" AS ENUM ('ASSIGNED', 'DRAFT_SAVED', 'COMPLETED', 'CANCELLED');

-- CreateTable
CREATE TABLE "observation_definitions" (
    "id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "version" INTEGER NOT NULL,
    "type" "ObservationType" NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "body" JSONB NOT NULL,
    "published_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "observation_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "observation_assignments" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "definition_id" UUID NOT NULL,
    "assigned_to_person_id" VARCHAR(64) NOT NULL,
    "assigned_to_name" VARCHAR(150) NOT NULL,
    "assigned_to_email" VARCHAR(100) NOT NULL,
    "assigned_by_id" UUID NOT NULL,
    "due_date" DATE NOT NULL,
    "notes" VARCHAR(500),
    "status" "ObservationStatus" NOT NULL DEFAULT 'PENDING',
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_id" UUID,
    "cancellation_reason" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "observation_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fedc_observations" (
    "id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "observation_date" DATE NOT NULL,
    "responses" JSONB NOT NULL,
    "milestone_scores" JSONB NOT NULL,
    "total_score" INTEGER NOT NULL,
    "max_score" INTEGER NOT NULL,
    "notes" VARCHAR(2000),
    "observer_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fedc_observations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "observation_changes" (
    "id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "action" "ObservationAction" NOT NULL,
    "changed_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "observation_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "observation_definitions_key_version_key" ON "observation_definitions"("key", "version");

-- CreateIndex
CREATE INDEX "observation_assignments_assigned_to_person_id_status_idx" ON "observation_assignments"("assigned_to_person_id", "status");

-- CreateIndex
CREATE INDEX "observation_assignments_student_id_idx" ON "observation_assignments"("student_id");

-- CreateIndex
CREATE INDEX "observation_assignments_status_due_date_idx" ON "observation_assignments"("status", "due_date");

-- CreateIndex
CREATE UNIQUE INDEX "fedc_observations_assignment_id_key" ON "fedc_observations"("assignment_id");

-- CreateIndex
CREATE INDEX "observation_changes_assignment_id_created_at_idx" ON "observation_changes"("assignment_id", "created_at");

-- AddForeignKey
ALTER TABLE "observation_definitions" ADD CONSTRAINT "observation_definitions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observation_assignments" ADD CONSTRAINT "observation_assignments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observation_assignments" ADD CONSTRAINT "observation_assignments_definition_id_fkey" FOREIGN KEY ("definition_id") REFERENCES "observation_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observation_assignments" ADD CONSTRAINT "observation_assignments_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observation_assignments" ADD CONSTRAINT "observation_assignments_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fedc_observations" ADD CONSTRAINT "fedc_observations_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "observation_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fedc_observations" ADD CONSTRAINT "fedc_observations_observer_id_fkey" FOREIGN KEY ("observer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observation_changes" ADD CONSTRAINT "observation_changes_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "observation_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "observation_changes" ADD CONSTRAINT "observation_changes_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
