import type { ClassReportStatus, ReportPillar } from "../generated/prisma/client";
import type { ReportSubjectSource } from "../constants/class-report";
import type { ClassReportReviewResponse, ReportWriterResponse } from "./class-report-model";
import type { IepStudentWords } from "./iep-report-model";

export type MidActivityResponse = { subject: { id: string; name: string }; learning_focus: string; version: number; source: ReportSubjectSource; writers: ReportWriterResponse[] };
export type MidPillarResponse<T> = { pillar: ReportPillar; activities: T[] };

export type MidSemesterReportResponse = {
  id: string;
  class: { id: string; name: string };
  semester: { id: string; name: string; position: number; start_date: string; mid_date: string };
  status: ClassReportStatus;
  version: number;
  pillars: MidPillarResponse<MidActivityResponse>[];
  can_send: boolean;
  can_submit: boolean;
  can_review: boolean;
  not_ready_students: number;
  reviews: ClassReportReviewResponse[];
};

export type MidStudentActivityResponse = {
  subject: { id: string; name: string };
  learning_focus: string;
  accomplishments: string;
  areas_of_growth: string;
  classroom_support: string;
  parental_support: string;
  closing: string;
  // 0 until something is written.
  version: number;
  can_write: boolean;
  photos: { id: string; name: string }[];
};

export type MidStudentReportResponse = {
  student: { id: string; full_name: string; nick_name: string; gender: string };
  class_label: string | null;
  student_words: IepStudentWords;
  semester: { id: string; name: string; position: number };
  status: ClassReportStatus;
  can_write: boolean;
  pillars: MidPillarResponse<MidStudentActivityResponse>[];
};

export type MidOverviewResponse = {
  activities: { id: string; name: string; pillar: ReportPillar }[];
  students: { id: string; full_name: string; nick_name: string; activities: Record<string, "EMPTY" | "PARTIAL" | "DONE"> }[];
};

// What the Mid Semester sheet of a student shows: the profile on the cover and, under each pillar, the activities with the learning focus, the texts and the gallery.
export type MidSemesterSheetResponse = {
  student: { id: string; full_name: string; nick_name: string };
  class: { name: string; label: string };
  semester: { id: string; name: string; position: number };
  status: ClassReportStatus;
  profile: { birth_date: string | null; father: string | null; mother: string | null; phone: string | null; address: string | null };
  pillars: MidPillarResponse<MidStudentActivityResponse>[];
};
