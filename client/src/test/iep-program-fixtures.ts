import { Gender } from "#lib/constants/academic.ts";
import { IepCatalogKind, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import type { IepCatalogItem, IepProgram, IepProgramContent, IepProgramProfile } from "#lib/validation/iep-program.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";

export const PROGRAM_ID = "e1a10000-0000-4000-8000-000000000001";
export const SEMESTER_ID = "e2b20000-0000-4000-8000-000000000001";
const GOAL = "e3c30000-0000-4000-8000-000000000001";
const SHORT = "e4d40000-0000-4000-8000-000000000001";

export const emptyContent = (): IepProgramContent => ({
  IDENTITY: { need_basis: null, placement: null },
  TEAM: {},
  PERFORMANCE: { assessments: "", strengths: [], needs: [], impacts: [] },
  SERVICES: { subjects: [], non_academic: { duration: null, frequency: null, location: "", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } },
  GOALS: { goals: [], learning: [] },
  SCHEDULE: { services: [] },
  MEASURES: { methods: [], other: "", communication: [] },
  HOME: { items: [] },
  CONSENT: { decision: null, name: "", date: null },
});

// What the IEP needs to be sent: every section but the team and the consent.
export const completeContent = (): IepProgramContent => ({
  ...emptyContent(),
  IDENTITY: { need_basis: "IDENTIFIED" as IepProgramContent["IDENTITY"]["need_basis"], placement: null },
  PERFORMANCE: { assessments: "Reading check", strengths: [], needs: [], impacts: [] },
  SERVICES: { subjects: [{ subject_id: null, subject: "Matematika", adaptation: null }], non_academic: { duration: null, frequency: null, location: "", items: [] }, accommodations: { instructional: [], environment: [], assessment: [] } },
  SCHEDULE: { services: [{ name: "One on one", days: [], modification: false, accommodation: false, duration: null, frequency: null, location: "", focus: "" }] },
  MEASURES: { methods: [], other: "Portfolio", communication: [] },
  HOME: { items: [{ title: "Focus", text: "Set one target" }] },
  GOALS: {
    learning: [],
    goals: [{ id: GOAL, number: "1", statement: "Reads a text alone", short_goals: [{ id: SHORT, number: "1.1", statement: "Reads a page alone", strategies: [{ title: "Read aloud", description: "Reads aloud with the teacher" }] }] }],
  },
});

// An IEP just begun: the reason and one goal are written, nothing else.
export const startedContent = (): IepProgramContent => ({ ...emptyContent(), IDENTITY: completeContent().IDENTITY, GOALS: completeContent().GOALS });

export const profile = (over: Partial<IepProgramProfile> = {}): IepProgramProfile => ({
  gender: Gender.FEMALE,
  grade: "Grade 8",
  unit: "Junior High",
  parents: [{ name: "Raden Soerjo", relationship: "FATHER" }],
  birth_date: "2012-03-14",
  age: { years: 14, months: 8 },
  address: "Jl. Merpati No. 12, Ciputat",
  phone: "08121234567",
  team: [
    { role: "PRINCIPAL" as never, name: "Mahrukh Bashir", relationship: null },
    { role: "CLASS_TEACHER" as never, name: "Najmi Silmi", relationship: null },
    { role: "SE_TEACHER" as never, name: "Guru SE", relationship: null },
    { role: "SE_HEAD" as never, name: null, relationship: null },
    { role: "PARENT" as never, name: "Raden Soerjo", relationship: "FATHER" },
  ],
  ...over,
});

export const REQUIRED = [
  IepProgramSection.IDENTITY,
  IepProgramSection.PERFORMANCE,
  IepProgramSection.SERVICES,
  IepProgramSection.GOALS,
  IepProgramSection.SCHEDULE,
  IepProgramSection.MEASURES,
  IepProgramSection.HOME,
];

export const iepProgram = (over: Partial<IepProgram> = {}): IepProgram => ({
  id: PROGRAM_ID,
  student: { id: IEP_STUDENT_ID, nis: "2600009", full_name: "Alya Putri" },
  class_subjects: [],
  semester: { id: SEMESTER_ID, name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" },
  status: IepProgramStatus.DRAFT,
  version: 1,
  can_write: true,
  can_manage: false,
  // Where the unit has no phases set, whoever coordinates it reviews.
  can_review: over.can_manage === true && over.status === IepProgramStatus.IN_REVIEW,
  review: { phases: [], phase: null, blocked: null },
  can_record_consent: false,
  can_pull_back: false,
  profile: profile(),
  content: emptyContent(),
  done_sections: [],
  required_sections: REQUIRED,
  revision_requested: false,
  notes: [],
  submitted_at: null,
  approved_at: null,
  approved_by: null,
  created_by: "sari@millennia21.id",
  created_at: "2026-11-05T03:00:00.000Z",
  updated_at: "2026-11-05T03:00:00.000Z",
  ...over,
});

let counter = 0;
export const catalogItem = (kind: IepCatalogKind, label: string, over: Partial<IepCatalogItem> = {}): IepCatalogItem => ({
  id: `f5e50000-0000-4000-8000-${String(++counter).padStart(12, "0")}`,
  kind,
  label,
  position: 1,
  is_active: true,
  version: 1,
  from_central: false,
  ...over,
});

export const CATALOG = [
  catalogItem(IepCatalogKind.PLACEMENT, "Kelas Reguler dengan bantuan guru pembimbing"),
  catalogItem(IepCatalogKind.PERFORMANCE_AREA, "Area Membaca"),
  catalogItem(IepCatalogKind.PERFORMANCE_AREA, "Area Kognitif"),
  catalogItem(IepCatalogKind.EVALUATION_METHOD, "Portofolio"),
  catalogItem(IepCatalogKind.SUBJECT, "Matematika"),
  catalogItem(IepCatalogKind.SUBJECT, "Science"),
  catalogItem(IepCatalogKind.NON_ACADEMIC_SERVICE, "Resting"),
  catalogItem(IepCatalogKind.NON_ACADEMIC_SERVICE, "Motorik"),
  catalogItem(IepCatalogKind.ACCOMMODATION_INSTRUCTIONAL, "Planner harian"),
  catalogItem(IepCatalogKind.ACCOMMODATION_INSTRUCTIONAL, "Chunking"),
  catalogItem(IepCatalogKind.ACCOMMODATION_ENVIRONMENT, "Ruangan terpisah"),
  catalogItem(IepCatalogKind.ACCOMMODATION_ASSESSMENT, "Waktu lebih panjang"),
];

export const programList = (over: Partial<{ items: { id: string; semester: { id: string; name: string; start_date: string; end_date: string }; status: IepProgramStatus; revision_requested: boolean; version: number; updated_at: string }[]; startable: { id: string; name: string; start_date: string; end_date: string }[]; can_create: boolean }> = {}) => ({
  items: [{ id: PROGRAM_ID, semester: { id: SEMESTER_ID, name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" }, status: IepProgramStatus.DRAFT, revision_requested: false, version: 1, updated_at: "2026-11-05T03:00:00.000Z" }],
  startable: [],
  can_create: true,
  ...over,
});
