-- The weeks of a semester that the IEP plans follow.
CREATE TABLE "iep_weeks" (
    "id" UUID NOT NULL,
    "semester_id" UUID NOT NULL,
    "month" VARCHAR(7) NOT NULL,
    "week_number" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "edited_by_id" UUID,
    "edited_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "iep_weeks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iep_weeks_semester_id_month_week_number_key" ON "iep_weeks"("semester_id", "month", "week_number");
CREATE INDEX "iep_weeks_semester_id_start_date_idx" ON "iep_weeks"("semester_id", "start_date");

ALTER TABLE "iep_weeks" ADD CONSTRAINT "iep_weeks_semester_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
