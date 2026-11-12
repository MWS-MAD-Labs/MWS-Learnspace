-- A plan is one week and its report is Weekly; Monthly sums up the weekly reports of a month, like Mid Semester and Semester.
ALTER TYPE "IepReportType" RENAME VALUE 'PLAN' TO 'WEEKLY';
ALTER TYPE "IepReportType" ADD VALUE 'MONTHLY' BEFORE 'MID_SEMESTER';
