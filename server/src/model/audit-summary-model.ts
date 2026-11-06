export type AttendanceAuditWeek = { week_start: string; submitted: number; corrected: number };

export type ObservationAuditWeek = {
  week_start: string;
  assigned: number;
  draft_saved: number;
  completed: number;
  cancelled: number;
  viewed: number;
};

export type AuditSummaryResponse = {
  attendance: AttendanceAuditWeek[];
  observations: ObservationAuditWeek[];
};
