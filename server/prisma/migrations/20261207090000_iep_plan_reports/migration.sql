-- A plan holds the weeks of a month, and each week has its own weekly report: the plan of a report is no longer unique.
DROP INDEX "iep_reports_plan_id_key";
CREATE INDEX "iep_reports_plan_id_idx" ON "iep_reports"("plan_id");
