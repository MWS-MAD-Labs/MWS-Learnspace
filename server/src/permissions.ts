import { definePermissions } from "mws-central-auth/access";

// The one list of Learnspace permissions. Sent to Central with `bun run permissions:sync`.
export enum Permission {
  USE = "learnspace.use",
  STUDENTS_READ_ALL = "learnspace.students.read-all",
  ATTENDANCE_READ = "learnspace.attendance.read",
  ATTENDANCE_RECORD = "learnspace.attendance.record",
  ATTENDANCE_MANAGE = "learnspace.attendance.manage",
  ATTENDANCE_APPROVE = "learnspace.attendance.approve",
  AUDIT_READ = "learnspace.audit.read",
  OBSERVATION_READ = "learnspace.observation.read",
  OBSERVATION_RECORD = "learnspace.observation.record",
  OBSERVATION_MANAGE = "learnspace.observation.manage",
  IEP_READ = "learnspace.iep.read",
  IEP_WRITE = "learnspace.iep.write",
  IEP_MANAGE = "learnspace.iep.manage",
  IEP_APPROVE = "learnspace.iep.approve",
  IEP_CALENDAR = "learnspace.iep.calendar",
  MTSS_READ = "learnspace.mtss.read",
  MTSS_WRITE = "learnspace.mtss.write",
  MTSS_MANAGE = "learnspace.mtss.manage",
  DIRECTORY_READ = "learnspace.directory.read",
  GUARDIAN_READ = "learnspace.guardian.read",
  GUARDIAN_MANAGE = "learnspace.guardian.manage",
  REPORT_READ = "learnspace.report.read",
  REPORT_WRITE = "learnspace.report.write",
  REPORT_MANAGE = "learnspace.report.manage",
  REPORT_APPROVE = "learnspace.report.approve",
  REPORT_REVIEW = "learnspace.report.review",
  SCOPE_ORGANIZATION = "learnspace.scope.organization",
}

export const permissions = definePermissions({
  application: "learnspace",
  permissions: [
    { key: Permission.USE, description: "Sign in to Learnspace" },
    { key: Permission.STUDENTS_READ_ALL, description: "See students of every class" },
    { key: Permission.ATTENDANCE_READ, description: "See attendance of every class" },
    {
      key: Permission.ATTENDANCE_RECORD,
      description: "Record attendance for classes or students you are assigned to",
    },
    {
      key: Permission.ATTENDANCE_MANAGE,
      description: "Record attendance for every class",
      requires: [Permission.ATTENDANCE_READ],
    },
    {
      key: Permission.ATTENDANCE_APPROVE,
      description: "Approve or reject attendance corrections in your unit",
      requires: [Permission.ATTENDANCE_READ],
    },
    { key: Permission.AUDIT_READ, description: "Read the audit logs of attendance and observations" },
    { key: Permission.OBSERVATION_READ, description: "See special education observations of students in your reach" },
    { key: Permission.OBSERVATION_RECORD, description: "Fill in observations assigned to you" },
    {
      key: Permission.OBSERVATION_MANAGE,
      description: "Create instruments, assign observations and cancel them",
      requires: [Permission.OBSERVATION_READ],
    },
    { key: Permission.IEP_READ, description: "See the IEP of students you support, or of your unit with manage" },
    {
      key: Permission.IEP_WRITE,
      description: "Write goals of the IEP of students you support",
      requires: [Permission.IEP_READ],
    },
    {
      key: Permission.IEP_MANAGE,
      description: "Write goals for every student of your unit, set when an IEP is ready, and reopen goals",
      requires: [Permission.IEP_READ],
    },
    {
      key: Permission.IEP_APPROVE,
      description: "Review the IEP reports of the students in your unit as director, approve them or ask for a revision",
      requires: [Permission.IEP_READ],
    },
    {
      key: Permission.IEP_CALENDAR,
      description: "Change the dates of the weeks the IEP plans follow",
      requires: [Permission.IEP_READ],
    },
    { key: Permission.MTSS_READ, description: "See the MTSS cases of students you support or teach, or of your unit with manage, and the strategy library" },
    {
      key: Permission.MTSS_WRITE,
      description: "Open MTSS cases and fill in their intake for students you support or teach",
      requires: [Permission.MTSS_READ],
    },
    {
      key: Permission.MTSS_MANAGE,
      description: "Keep the MTSS strategy library, open cases for the students of your unit, and lead or hand over cases",
      requires: [Permission.MTSS_READ],
    },
    { key: Permission.DIRECTORY_READ, description: "See the administrative student and teacher directory" },
    { key: Permission.GUARDIAN_READ, description: "See when families can open the portal and how long they can read reports" },
    {
      key: Permission.GUARDIAN_MANAGE,
      description: "Set when families can open the portal and how long they can read reports",
      requires: [Permission.GUARDIAN_READ],
    },
    { key: Permission.REPORT_READ, description: "See the class monthly reports of the classes you teach, or of your unit with manage" },
    {
      key: Permission.REPORT_WRITE,
      description: "Write the class monthly reports of the subjects you teach, or all of them as homeroom teacher",
      requires: [Permission.REPORT_READ],
    },
    {
      key: Permission.REPORT_MANAGE,
      description: "Choose the subjects of each grade of your unit for the class monthly reports",
      requires: [Permission.REPORT_READ],
    },
    {
      key: Permission.REPORT_REVIEW,
      description: "Review the class narratives as the vice principal, between the coordinator and the principal, where the unit has that stage",
      requires: [Permission.REPORT_READ],
    },
    {
      key: Permission.REPORT_APPROVE,
      description: "Approve the class monthly reports as the principal, after the coordinator has",
      requires: [Permission.REPORT_READ],
    },
    { key: Permission.SCOPE_ORGANIZATION, description: "See every unit, not only your own" },
  ],
});
