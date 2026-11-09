// Same keys as server/src/permissions.ts. Change both together.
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
  SCOPE_ORGANIZATION = "learnspace.scope.organization",
}
