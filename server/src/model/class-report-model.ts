import type { ReportSubjectSource } from "../constants/class-report";

export type ReportWriterResponse = { person_id: string; name: string };

// A subject of a class for its monthly report and who writes it: the subject teachers of the class for it, or its homeroom teachers.
export type ClassReportSubjectResponse = { subject: { id: string; name: string }; source: ReportSubjectSource; writers: ReportWriterResponse[] };

export type GradeSubjectsResponse = { grade: { id: string; name: string }; subjects: { id: string; name: string }[] };
