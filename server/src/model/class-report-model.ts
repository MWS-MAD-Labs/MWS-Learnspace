import type { ReviewBlock, WaitingAct, WaitingRole } from "../constants/iep-narrative";
import type {
  ClassNarrativeStatus,
  ClassReportKind,
  ReviewKind,
} from "../generated/prisma/client";
import type {
  ClassReportDecision,
  ClassReportDeliveryState,
  ClassReportStatus,
  ReportProgress,
  ReportRailStage,
  ReportScale,
  ReportSubjectSource,
} from "../constants/class-report";
import type { ClassNarrativeDecision, ReportPillar, TeacherRole } from "../generated/prisma/client";
import type { IepStudentWords } from "./iep-report-model";
import type { ReviewChainResponse } from "./class-narrative-model";

export type ReportWriterResponse = { person_id: string; name: string };

// A subject of a class for its monthly report, the scale it is marked on, and who writes it: the subject teachers of the class for it, or its homeroom teachers.
export type ClassReportSubjectResponse = {
  subject: {
    id: string;
    name: string;
    is_religion_subject?: boolean;
    religion_coverage_mode?: "ALL" | "SELECTED";
    religion_codes?: string[];
  };
  grades: { id: string; name: string }[];
  scale: ReportScale;
  level_names: string[];
  source: ReportSubjectSource;
  writers: ReportWriterResponse[];
  homeroom_held: boolean;
};

// A subject of a class as the Subjects tab shows it: the pillar it is under (none while Central has not placed it), who teaches it and as what.
export type ClassSubjectListItem = {
  subject: {
    id: string;
    name: string;
    pillar: ReportPillar | null;
    is_religion_subject: boolean;
    religion_coverage_mode: "ALL" | "SELECTED";
    religion_codes: string[];
  };
  grades: { id: string; name: string }[];
  homeroom_held: boolean;
  source: ReportSubjectSource;
  writers: { person_id: string; name: string; role: TeacherRole }[];
};

export type GradeSubjectsResponse = {
  grade: { id: string; name: string; from_central: boolean };
  subjects: { id: string; name: string; scale: ReportScale }[];
};

// What the screen that sets the subjects of the grades needs: the grades the person manages with the subjects each has, and every subject that can be chosen.
// The names of the levels of the narrative of one kind of report, lowest first.
export type ReportScaleResponse = { kind: ClassReportKind; levels: string[] };

// The names of the levels of one subject scale in a unit, lowest first.
export type SubjectScaleResponse = { scale: ReportScale; levels: string[] };

export type GradeSetupResponse = {
  subjects: { id: string; name: string }[];
  // The review chain and the scales of each unit the person sees.
  units: {
    id: string;
    name: string;
    phases: ReviewChainResponse["phases"];
    chains: {
      kind: ReviewKind;
      phases: ReviewChainResponse["phases"];
      versions: ReviewChainResponse["versions"];
      // What is still to be set for the phases used today, and the class reports that wait because nobody can decide on them.
      missing: ReviewBlock | null;
      waiting: { month: string; count: number }[];
      // The classes whose own phases have no sign-off.
      classes: string[];
    }[];
    scales: ReportScaleResponse[];
    subject_scales: SubjectScaleResponse[];
  }[];
  grades: {
    id: string;
    name: string;
    from_central: boolean;
    unit: { id: string; name: string } | null;
    classes: { id: string; name: string }[];
    subjects: {
      id: string;
      name: string;
      pillar: ReportPillar | null;
      scale: ReportScale;
    }[];
    sections: ReportSectionResponse[];
  }[];
};

// A part of the Monthly report of a grade; `subject_id` keeps its words, `subjects` are the subjects of Central it covers.
export type ReportSectionResponse = {
  id: string;
  subject_id: string;
  name: string;
  scale: ReportScale;
  position: number;
  subjects: { id: string; name: string; pillar: ReportPillar | null }[];
};

export type ReportObjective = { id: string; text: string };

// One subject of the monthly report of a class: what it taught and aimed at in the month, the same for every student of the class.
export type ClassReportSectionResponse = {
  // The pillar of the philosophy of the school the subject is under, the same subject as in the Mid Semester report; null while Central has not placed it.
  subject: { id: string; name: string; pillar: ReportPillar | null };
  // The homeroom teachers hold the subject (such as PBL), written by them whatever subject teachers the class has.
  homeroom_held: boolean;
  scale: ReportScale;
  // The names of the levels of the scale, lowest first: the unit's, or those the narrative was approved with.
  level_names: string[];
  focus: string;
  objectives: ReportObjective[];
  version: number;
  source: ReportSubjectSource;
  writers: ReportWriterResponse[];
  // The person may write this section now: they write the subject and the report is still a draft.
  can_write: boolean;
};

export type ClassReportReviewResponse = {
  decision: ClassReportDecision;
  comment: string;
  actor_name: string;
  created_at: string;
};

// Where the sending of an approved report to the guardians stands: when, how many guardians, how many have read it.
export type ClassReportDeliveryResponse = {
  state: ClassReportDeliveryState | null;
  send_on: string | null;
  sent_at: string | null;
  guardian_count: number;
  acknowledged_count: number;
  // The guardians of the class who did not get the email notice yet.
  notice_waiting: number;
  // The notices that failed to send, so the caller can distinguish them from skipped notices while the portal was closed.
  notice_failed: number;
  note: string | null;
  can_send: boolean;
};

export type ClassReportPublicationResponse = {
  id: string;
  number: number;
  status: "PUBLISHED" | "SUPERSEDED";
  published_at: string;
  published_by: { name: string };
  guardians: {
    id: string;
    full_name: string;
    relationship: string;
    acknowledged_at: string | null;
    notice: {
      state: "SENT" | "FAILED" | "SKIPPED";
      at: string;
      error: string | null;
    } | null;
  }[];
};

export type ClassReportResponse = {
  id: string;
  class: { id: string; name: string };
  month: string;
  status: ClassReportStatus;
  version: number;
  // The general learning focus of the month, read before the focus of each subject; empty until the narrative is approved.
  focus_general: string;
  subjects: ClassReportSectionResponse[];
  // Newest first.
  reviews: ClassReportReviewResponse[];
  // Null until the report is approved.
  delivery: ClassReportDeliveryResponse | null;
  // Some guardian has not got the notice yet, and the person may send it again.
  can_resend: boolean;
};

export type StudentReportSubjectResponse = {
  subject: { id: string; name: string; pillar: ReportPillar | null };
  homeroom_held: boolean;
  scale: ReportScale;
  level_names: string[];
  objectives: ReportObjective[];
  highlight: string;
  // { objectiveId: level, 1 up to the number of names }
  levels: Record<string, number>;
  // 0 until something is written.
  version: number;
  can_write: boolean;
};

export type ClassReportPhotoItem = {
  id: string;
  name: string;
  is_main: boolean;
};

export type StudentReportResponse = {
  student: { id: string; full_name: string; nick_name: string; gender: string };
  // The narrative of the month is approved: the levels of the students wait for it.
  narrative_approved: boolean;
  // "Grade 1 Alpha" and the people around the student, for the words a text of a level may name.
  class_label: string | null;
  // The grade of the class of the student: the words kept for a subject may be for it.
  grade_id: string | null;
  student_words: IepStudentWords;
  month: string;
  status: ClassReportStatus;
  // The learning focus is shared by every student in the class.
  focus_general: string;
  // The homeroom summary level whose text reaches this student.
  summary_level: number | null;
  // The highlights of the month, one text across the subjects.
  highlights: string;
  areas_of_growth: string;
  goals_next_month: string;
  classroom_support: string;
  parental_support: string;
  closing: string;
  // 0 until something is written.
  version: number;
  can_write: boolean;
  can_add_photos: boolean;
  subjects: StudentReportSubjectResponse[];
  // The photos of the highlights of the month: the main one first, then the oldest.
  photos: ClassReportPhotoItem[];
};

export type ReportOverviewResponse = {
  month: string;
  // The narrative of the month is approved: before that the subjects it writes are written in the narrative.
  narrative_approved: boolean;
  // The person is the homeroom teacher and the report can still be changed: the photos are theirs to add.
  can_add_photos: boolean;
  status: ClassReportStatus;
  subjects: { id: string; name: string; pillar: ReportPillar | null }[];
  // `photos` is how many photos of the highlights the student has: the homeroom teacher adds them.
  students: {
    id: string;
    nis: string | null;
    full_name: string;
    nick_name: string;
    homeroom: ReportProgress;
    photos: number;
    subjects: Record<string, ReportProgress>;
  }[];
};

export type ReportProgressSubject = {
  subject_id: string;
  name: string;
  scale: ReportScale;
  level_names: string[];
  // Students with at least one objective marked.
  marked_students: number;
  // How many students stand at each level, lowest first, one for each name.
  levels: number[];
  // The mean level of those students, null when none is marked.
  average: number | null;
};

// Where one report of a class stands: its narrative (null before anyone writes it) and its sending to the guardians (null before it is approved).
// While it is written, how many of its parts are done: the subjects that have a writer and, for a monthly one with a homeroom teacher, the homeroom summary.
// While it is with the editor, the phase that holds it (0 is the first) of how many, who in it has still to approve, and whether that is the person asking.
export type ClassReportTrackerCell = {
  narrative_status: ClassNarrativeStatus | null;
  delivery_state: ClassReportDeliveryState | null;
  send_on: string | null;
  progress: { done: number; total: number } | null;
  review: {
    phase: number;
    phase_name: string | null;
    phases: number;
    blocked: ReviewBlock | null;
    reviewers: { id: string; name: string }[];
    waiting_for_me: boolean;
    version: number;
  } | null;
  // First sent to review after the day the teachers had to finish.
  late: boolean;
  // Approved at a sign-off phase; a report from before there was one is only approved.
  signed_off: boolean;
  waiting_for: WaitingRole | null;
  // Something of it is for the person asking to do: a decision, or a part of a revision.
  waiting_for_me: boolean;
  // What happened between the writers and the reviewers, oldest first.
  trail: ClassReportTrackerEvent[];
};

export type ClassReportTrackerEvent = { decision: ClassNarrativeDecision; actor_name: string; at: string; phase: number | null; points: number };

// A report that waits for the person, of any month. `since` is the day it came to them.
export type WaitingReportResponse = {
  class: { id: string; name: string };
  kind: ClassReportKind;
  month: string;
  semester: { id: string; name: string } | null;
  act: WaitingAct;
  phase_name: string | null;
  points: number;
  since: string | null;
};

// One class in the tracker with the one report of the month: the Mid Semester or Semester report in the month its period ends (`semester` names it),
// the monthly report in every other month.
export type ClassReportTrackerItem = {
  class: {
    id: string;
    name: string;
    grade_name: string;
    unit_name: string | null;
  };
  homeroom: ReportWriterResponse[];
  kind: ClassReportKind;
  semester: { id: string; name: string } | null;
  report: ClassReportTrackerCell;
};

export type ClassReportTrackerResponse = {
  month: string;
  // The day the teachers have to finish this month, when a period of the family portal covers it.
  fill_deadline: string | null;
  items: ClassReportTrackerItem[];
};

// How a class stands over the months of its reports, and for one month how far it is written and who needs attention.
export type ClassReportProgressResponse = {
  month: string | null;
  // `stage` is how far the month is written, from the narrative and the report; `narrative_status` is where the narrative of the month stands, if it has one.
  months: {
    month: string;
    status: ClassReportStatus;
    narrative_status: ClassNarrativeStatus | null;
    stage: ReportRailStage;
    students: number;
    subjects: ReportProgressSubject[];
  }[];
  completion: {
    students: number;
    students_done: number;
    subjects: number;
    subjects_done: number;
    status: ClassReportStatus;
  } | null;
  attention: {
    student: { id: string; full_name: string };
    subjects: string[];
  }[];
};

// One student for one month, whole, as the sheet and the PDF are made from it.
// The profile on the cover of a report.
export type StudentProfile = {
  birth_date: string | null;
  father: string | null;
  mother: string | null;
  father_phone: string | null;
  mother_phone: string | null;
  address: string | null;
};

export type ClassReportSheetResponse = {
  student: { id: string; full_name: string; nick_name: string; gender: string };
  class: { id: string; name: string };
  // Missing from the copies kept before the profile was on the sheet.
  profile?: StudentProfile;
  month: string;
  status: ClassReportStatus;
  // Missing from the copies kept before the general focus existed.
  focus_general?: string;
  // `level_names` is missing from the copies kept before a unit could name the levels: they used the default names.
  subjects: {
    subject: { id: string; name: string };
    scale: ReportScale;
    level_names?: string[];
    focus: string;
    objectives: ReportObjective[];
    highlight: string;
    levels: Record<string, number>;
  }[];
  // Missing from the copies kept before the highlights were one text for the student.
  highlights?: string;
  areas_of_growth: string;
  goals_next_month: string;
  classroom_support: string;
  parental_support: string;
  closing: string;
  photos: ClassReportPhotoItem[];
};
