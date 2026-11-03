import { definePermissions } from "mws-central-auth/access";

// The one list of Learnspace permissions. Sent to Central with `bun run permissions:sync`.
export enum Permission {
  USE = "learnspace.use",
  STUDENTS_READ_ALL = "learnspace.students.read-all",
  ATTENDANCE_READ = "learnspace.attendance.read",
  ATTENDANCE_RECORD = "learnspace.attendance.record",
  ATTENDANCE_MANAGE = "learnspace.attendance.manage",
  AUDIT_READ = "learnspace.audit.read",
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
    { key: Permission.AUDIT_READ, description: "Read the attendance audit log" },
    { key: Permission.SCOPE_ORGANIZATION, description: "See every unit, not only your own" },
  ],
});
