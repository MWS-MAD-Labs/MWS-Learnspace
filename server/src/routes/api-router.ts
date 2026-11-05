import { Hono } from "hono";
import { academicYearRouter } from "./academic-year-router";
import { attendanceRouter } from "./attendance-router";
import { authRouter } from "./auth-router";
import { classRouter } from "./class-router";
import { healthRouter } from "./health-router";
import { holidayRouter } from "./holiday-router";
import { iepRouter } from "./iep-router";
import { schoolHourRouter } from "./school-hour-router";
import { observationRouter } from "./observation-router";
import { subjectRouter } from "./subject-router";
import { supportStudentRouter } from "./support-student-router";
import { teachingAssignmentRouter } from "./teaching-assignment-router";

export const apiRouter = new Hono();

apiRouter.route("/health", healthRouter);
apiRouter.route("/auth", authRouter);
apiRouter.route("/academic-years", academicYearRouter);
apiRouter.route("/classes", classRouter);
apiRouter.route("/subjects", subjectRouter);
apiRouter.route("/teaching-assignments", teachingAssignmentRouter);
apiRouter.route("/support-students", supportStudentRouter);
apiRouter.route("/attendance", attendanceRouter);
apiRouter.route("/school-holidays", holidayRouter);
apiRouter.route("/school-hours", schoolHourRouter);
apiRouter.route("/iep", iepRouter);
apiRouter.route("/", observationRouter);
