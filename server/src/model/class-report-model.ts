import type { ClassReportStatus, ReportProgress, ReportScale, ReportSubjectSource } from "../constants/class-report";

export type ReportWriterResponse = { person_id: string; name: string };

// A subject of a class for its monthly report, the scale it is marked on, and who writes it: the subject teachers of the class for it, or its homeroom teachers.
export type ClassReportSubjectResponse = { subject: { id: string; name: string }; scale: ReportScale; source: ReportSubjectSource; writers: ReportWriterResponse[] };

export type GradeSubjectsResponse = { grade: { id: string; name: string }; subjects: { id: string; name: string; scale: ReportScale }[] };

// What the screen that sets the subjects of the grades needs: the grades the person manages with the subjects each has, and every subject that can be chosen.
export type GradeSetupResponse = {
  subjects: { id: string; name: string }[];
  grades: { id: string; name: string; unit: { id: string; name: string } | null; subjects: { id: string; name: string; scale: ReportScale }[] }[];
};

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

export type StudentReportSubjectResponse = {
  subject: { id: string; name: string };
  scale: ReportScale;
  objectives: ReportObjective[];
  highlight: string;
  // { objectiveId: 1 to 3 }
  levels: Record<string, number>;
  // 0 until something is written.
  version: number;
  can_write: boolean;
};

export type StudentReportResponse = {
  student: { id: string; full_name: string; nick_name: string; gender: string };
  month: string;
  status: ClassReportStatus;
  areas_of_growth: string;
  goals_next_month: string;
  classroom_support: string;
  parental_support: string;
  closing: string;
  // 0 until something is written.
  version: number;
  can_write: boolean;
  subjects: StudentReportSubjectResponse[];
};

export type ReportOverviewResponse = {
  month: string;
  status: ClassReportStatus;
  subjects: { id: string; name: string }[];
  students: { id: string; full_name: string; nick_name: string; homeroom: ReportProgress; subjects: Record<string, ReportProgress> }[];
};
