-- What the SE teacher writes in the last week of a month for the monthly report: its descriptive observation and the recommendations for the parents.
ALTER TABLE "iep_weekly_evidence" ADD COLUMN "month_observation" VARCHAR(4000),
ADD COLUMN "month_recommendations" TEXT[] DEFAULT ARRAY[]::TEXT[];
