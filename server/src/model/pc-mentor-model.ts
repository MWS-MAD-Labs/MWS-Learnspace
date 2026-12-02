import type { ReportScale } from "../constants/class-report";
import type { PcDay } from "../generated/prisma/client";
import type { ReportObjective } from "./class-report-model";

// A report of the class of the student that has been opened: the month (`key` is YYYY-MM), or the semester (`key` is its id, `label` its name).
export type PcMentorReportItem = { kind: "MONTHLY" | "MID_SEMESTER" | "SEMESTER"; key: string; label: string | null; status: string };

export type PcMentorStudentItem = {
  id: string;
  full_name: string;
  nick_name: string;
  class: { id: string; name: string };
  reports: PcMentorReportItem[];
};

export type PcMentorRoomItem = { id: string; name: string; day: PcDay; students: PcMentorStudentItem[] };

export type PcMentorStudentsResponse = { rooms: PcMentorRoomItem[] };

type Header = {
  student: { id: string; full_name: string; nick_name: string };
  class: { id: string; name: string };
  status: string;
  can_write: boolean;
};

// The Passion subjects of the monthly report of one student, and only those.
export type PcMentorMonthlyResponse = Header & {
  month: string;
  subjects: { subject: { id: string; name: string }; scale: ReportScale; objectives: ReportObjective[]; highlight: string; levels: Record<string, number>; version: number }[];
};

// The Passion activities of a Mid Semester or Semester report of one student, and only those.
export type PcMentorPeriodResponse = Header & {
  semester: { id: string; name: string };
  activities: {
    subject: { id: string; name: string };
    learning_focus: string;
    accomplishments: string;
    areas_of_growth: string;
    classroom_support: string;
    parental_support: string;
    closing: string;
    version: number;
    photos: { id: string; name: string }[];
  }[];
};
