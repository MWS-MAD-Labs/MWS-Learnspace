import type { ClassReportStatus, ReportScale, ReportSubjectSource } from "../constants/class-report";

export type ReportWriterResponse = { person_id: string; name: string };

// A subject of a class for its monthly report, the scale it is marked on, and who writes it: the subject teachers of the class for it, or its homeroom teachers.
export type ClassReportSubjectResponse = { subject: { id: string; name: string }; scale: ReportScale; source: ReportSubjectSource; writers: ReportWriterResponse[] };

export type GradeSubjectsResponse = { grade: { id: string; name: string }; subjects: { id: string; name: string; scale: ReportScale }[] };

export type ReportObjective = { id: string; text: string };

// One subject of the monthly report of a class: what it taught and aimed at in the month, the same for every student of the class.
export type ClassReportSectionResponse = {
  subject: { id: string; name: string };
  scale: ReportScale;
  focus: string;
  objectives: ReportObjective[];
  version: number;
  source: ReportSubjectSource;
  writers: ReportWriterResponse[];
  // The person may write this section now: they write the subject and the report is still a draft.
  can_write: boolean;
};

export type ClassReportResponse = {
  id: string;
  class: { id: string; name: string };
  month: string;
  status: ClassReportStatus;
  version: number;
  subjects: ClassReportSectionResponse[];
};
