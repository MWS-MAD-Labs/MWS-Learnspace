import type { StudentProfile } from "./class-report-model";
import type { PeriodKind } from "../constants/class-report";
import type { ClassReportStatus, ReportPillar } from "../generated/prisma/client";
import type { ReportSubjectSource } from "../constants/class-report";
import type { ClassReportDeliveryResponse, ClassReportReviewResponse, ReportWriterResponse } from "./class-report-model";
import type { VaccineKey } from "../constants/class-report";
import type { MtssSnapshot } from "../service/mid-semester-mtss-service";
import type { MidAttendance } from "../service/student-health-service";
import type { IepStudentWords } from "./iep-report-model";

// `homeroom_held`: the homeroom teachers hold the activity. `can_write`: the person writes it now.
export type MidActivityResponse = { subject: { id: string; name: string }; learning_focus: string; version: number; source: ReportSubjectSource; writers: ReportWriterResponse[]; homeroom_held: boolean; can_write: boolean };
export type MidPillarResponse<T> = { pillar: ReportPillar | null; activities: T[] };

export type MidSemesterReportResponse = {
  id: string;
  class: { id: string; name: string };
  semester: { id: string; name: string; position: number; start_date: string; mid_date: string; period_end: string; kind: PeriodKind };
  status: ClassReportStatus;
  version: number;
  pillars: MidPillarResponse<MidActivityResponse>[];
  can_send: boolean;
  can_submit: boolean;
  can_review: boolean;
  not_ready_students: number;
  reviews: ClassReportReviewResponse[];
  // Where the sending to the guardians stands, as for the monthly report; none until the report is approved.
  delivery: ClassReportDeliveryResponse | null;
  // Some guardian has not got the notice yet, and the person may send it again.
  can_resend: boolean;
};

export type MidStudentActivityResponse = {
  subject: { id: string; name: string };
  homeroom_held: boolean;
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

// The health of a student in the report: what Central keeps (height, weight, vaccines), what the school counts (days away), and the health notes Central keeps (read only here).
export type MidHealthResponse = {
  height_cm: number | null;
  weight_kg: number | null;
  bmi: number | null;
  // False when Central could not be asked, so the page can say the measures are not known rather than not taken.
  measures_known: boolean;
  attendance: MidAttendance;
  vaccines: { vaccine_type: VaccineKey; received: boolean }[];
  health_info: string;
  dietary_habits: string;
  // The record the report keeps: its version, when it was taken from Central (null before it was), and whether the person may change it.
  version?: number;
  taken_at?: string | null;
  can_write?: boolean;
  // The measures of every Mid Semester and Semester report of the school year, the one of this report marked, for the table that compares them.
  history?: MidHealthHistoryRow[];
};

export type MidHealthHistoryRow = { semester_id: string; semester_name: string; position: number; kind: PeriodKind; height_cm: number | null; weight_kg: number | null; bmi: number | null; current: boolean };

export type MidStudentReportResponse = {
  student: { id: string; full_name: string; nick_name: string; gender: string };
  class_label: string | null;
  grade_id: string | null;
  student_words: IepStudentWords;
  semester: { id: string; name: string; position: number; kind: PeriodKind };
  status: ClassReportStatus;
  can_write: boolean;
  health: MidHealthResponse;
  // The photo of the student on the cover and on the Life @ Millennia WS page; none until the homeroom teacher adds one.
  // The formal photo of the cover, and the signature photo of the Life @ Millennia WS page.
  formal_photo: { id: string; name: string } | null;
  main_photo: { id: string; name: string } | null;
  // The homeroom teacher adds or takes away the main photo while the report is a draft.
  can_write_main_photo: boolean;
  // Made in the interventions of the class; shown here to look at.
  mtss: MtssSnapshot;
  pillars: MidPillarResponse<MidStudentActivityResponse>[];
  // Excellence: the events of the narrative, with what the report says of each for the student and the Gallery of the student in it.
  events: MidStudentEventResponse[];
};

export type MidStudentEventResponse = {
  id: string;
  title: string;
  // The words of the narrative for the student; kept in the report once the narrative is approved.
  text: string;
  photos: { id: string; name: string }[];
  // The homeroom teacher adds the photos while the report can be written.
  can_write: boolean;
};

export type MidOverviewResponse = {
  // The person is the homeroom teacher and the report can still be changed: the formal and the signature photo are theirs to add.
  can_add_photos: boolean;
  // The events of the narrative, whose Gallery is counted with the activities' (by the id of the event).
  events: { id: string; title: string }[];
  activities: { id: string; name: string; pillar: ReportPillar | null }[];
  // `photos`: the formal and the signature photo the homeroom teacher adds, and how many photos each activity has in its Gallery.
  students: { id: string; nis: string | null; full_name: string; nick_name: string; activities: Record<string, "EMPTY" | "PARTIAL" | "DONE">; photos: { formal: boolean; signature: boolean; gallery: Record<string, number> } }[];
};

// What the Mid Semester sheet of a student shows: the profile on the cover and, under each pillar, the activities with the learning focus, the texts and the gallery.
export type MidSemesterSheetResponse = {
  student: { id: string; full_name: string; nick_name: string };
  class: { name: string; label: string };
  // `kind` is missing from the copies kept before the Semester report was, which are all Mid Semester ones.
  semester: { id: string; name: string; position: number; kind?: PeriodKind };
  status: ClassReportStatus;
  profile: StudentProfile;
  health: MidHealthResponse;
  // The formal photo of the cover, and the signature photo of the Life @ Millennia WS page.
  formal_photo: { id: string; name: string } | null;
  main_photo: { id: string; name: string } | null;
  mtss: MtssSnapshot;
  pillars: MidPillarResponse<MidStudentActivityResponse>[];
  // Missing from the copies kept before the events were.
  events?: MidStudentEventResponse[];
};
