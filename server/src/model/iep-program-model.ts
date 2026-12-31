import type { ReviewBlock } from "../constants/iep-narrative";
import type { ReviewPhaseResponse } from "./class-narrative-model";
import type { IepProgramSections } from "../validation/iep-program-validation";
import { IepProgramSection, type IepTeamRole } from "../constants/iep-program";
import { formatIsoDate } from "../utils/date";
import type { Gender } from "../generated/prisma/client";

// What a new IEP holds: every section empty.
export const emptySections = (): IepProgramSections => ({
  [IepProgramSection.IDENTITY]: { need_basis: null, placement: null },
  [IepProgramSection.TEAM]: {},
  [IepProgramSection.PERFORMANCE]: { assessments: "", strengths: [], needs: [], impacts: [] },
  [IepProgramSection.SERVICES]: { subjects: [], non_academic: { duration: null, frequency: null, location: "", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } },
  [IepProgramSection.GOALS]: { goals: [], learning: [] },
  [IepProgramSection.SCHEDULE]: { services: [] },
  [IepProgramSection.MEASURES]: { methods: [], other: "", communication: [] },
  [IepProgramSection.HOME]: { items: [] },
  [IepProgramSection.CONSENT]: { decision: null, name: "", date: null },
});

type Goals = IepProgramSections[IepProgramSection.GOALS];

// The goals as they are read: the ids every goal and short term goal keeps, and the numbers counted from the order (1, 1.1, 1.2, 2, 2.1).
export type IepProgramGoalsResponse = {
  goals: (Omit<Goals["goals"][number], "id" | "short_goals"> & {
    id: string;
    number: string;
    short_goals: (Omit<Goals["goals"][number]["short_goals"][number], "id"> & { id: string; number: string })[];
  })[];
  learning: Goals["learning"];
};

export type IepProgramContent = Omit<IepProgramSections, IepProgramSection.GOALS> & { [IepProgramSection.GOALS]: IepProgramGoalsResponse };

export function numberGoals(goals: Goals): IepProgramGoalsResponse {
  return {
    learning: goals.learning,
    // Field by field: a goal written before may still hold an area, which a goal no longer has.
    goals: goals.goals.map((goal, index) => ({
      id: goal.id as string,
      number: String(index + 1),
      statement: goal.statement,
      short_goals: goal.short_goals.map((short, shortIndex) => ({ ...short, id: short.id as string, number: `${index + 1}.${shortIndex + 1}` })),
    })),
  };
}

// What the IEP shows of the student that Central holds: read, never written here.
export type IepProgramProfile = {
  gender: Gender;
  // The grade and the unit the student is in, for the heading of the document ("Junior High").
  grade: string | null;
  unit: string | null;
  // The active guardians, the primary one first: the names of the parents in the identity.
  parents: { name: string; relationship: "FATHER" | "MOTHER" | "GUARDIAN" | null }[];
  birth_date: string | null;
  age: { years: number; months: number } | null;
  address: string | null;
  phone: string | null;
  // The people that sign the IEP. A role with no one in Central has one row with no name.
  team: { role: IepTeamRole; name: string | null; relationship: "FATHER" | "MOTHER" | "GUARDIAN" | null }[];
};

// A point to revise in a section. `sent_at` and `round` are empty until the revision is requested; only the coordinators see it until then.
export type IepProgramNoteResponse = {
  id: string;
  section: IepProgramSection;
  text: string;
  status: "OPEN" | "RESOLVED" | "UNCLEAR" | "REPLIED" | "CLOSED";
  question: string | null;
  author: string;
  created_at: string;
  sent_at: string | null;
  round: number | null;
};

export type IepProgramResponse = {
  id: string;
  student: { id: string; nis: string | null; full_name: string; class_id: string | null };
  // Subjects available to this student's class, from the subjects Central assigned to its grade.
  class_subjects: { id: string; name: string }[];
  semester: { id: string; name: string; start_date: string; end_date: string };
  status: "DRAFT" | "IN_REVIEW" | "APPROVED";
  version: number;
  // The SE teacher of the student writes the draft.
  can_write: boolean;
  // The coordinator reopens it and records the consent.
  can_manage: boolean;
  // The caller decides on it now: a reviewer of the phase that holds it, or a coordinator where the unit has no phases set.
  can_review: boolean;
  review: { phases: ReviewPhaseResponse[]; phase: number | null; blocked: ReviewBlock | null };
  can_record_consent: boolean;
  // The SE teacher takes back what waits for the coordinator, until it is approved.
  can_pull_back: boolean;
  profile: IepProgramProfile;
  content: IepProgramContent;
  // The sections the SE teacher marked done, and the ones to mark before the IEP goes to the coordinator.
  done_sections: IepProgramSection[];
  required_sections: IepProgramSection[];
  // The IEP is back with the SE teacher for the points of the coordinator.
  revision_requested: boolean;
  // The points to revise, oldest first.
  notes: IepProgramNoteResponse[];
  submitted_at: string | null;
  approved_at: string | null;
  approved_by: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};

export type IepProgramItemResponse = {
  id: string;
  semester: { id: string; name: string; start_date: string; end_date: string };
  status: "DRAFT" | "IN_REVIEW" | "APPROVED";
  revision_requested: boolean;
  version: number;
  updated_at: string;
};

export type IepProgramListResponse = {
  items: IepProgramItemResponse[];
  // The running and the next semester while they have no IEP yet, whoever asks.
  startable: IepProgramItemResponse["semester"][];
  // Whether the caller may start the IEP of a semester for this student.
  can_create: boolean;
};

export type IepCatalogItemResponse = { id: string; kind: string; label: string; position: number; is_active: boolean; version: number; from_central: boolean };

export const semesterInfo = (semester: { id: string; name: string; start_date: Date; end_date: Date }) => ({
  id: semester.id,
  name: semester.name,
  start_date: formatIsoDate(semester.start_date),
  end_date: formatIsoDate(semester.end_date),
});
