import { ClassReportStatus, PeriodKind, ReportPillar } from "#lib/constants/class-report.ts";
import type { MidSheet } from "#lib/validation/mid-report.ts";

// A full Mid Semester sheet of a student, as the server sends it to the staff and the family: every part that the PDF draws.
export const SHEET_STUDENT = "a0000000-0000-4000-8000-000000000001";
export const SHEET_SEMESTER = "5e000000-0000-4000-8000-000000000001";
export const SHEET_MATH = "b0000000-0000-4000-8000-000000000001";
export const SHEET_FORMAL = "f0000000-0000-4000-8000-000000000001";
export const SHEET_MAIN = "f0000000-0000-4000-8000-000000000002";
export const SHEET_GALLERY = "f0000000-0000-4000-8000-000000000003";

export const midSheet = (extra: Partial<MidSheet> = {}): MidSheet => ({
  student: { id: SHEET_STUDENT, full_name: "Ana Lestari", nick_name: "Ana" },
  class: { name: "Alpha", label: "Grade 1 Alpha" },
  semester: { id: SHEET_SEMESTER, name: "Semester 1", position: 1, kind: PeriodKind.MID_SEMESTER },
  status: ClassReportStatus.APPROVED,
  profile: { birth_date: "2014-03-12", father: "Budi Lestari", mother: "Sari Lestari", father_phone: "0811", mother_phone: "0822", address: "Jl. Melati 1, Tangerang" },
  health: {
    height_cm: 120,
    weight_kg: 24,
    bmi: 16.7,
    measures_known: true,
    attendance: { with_permission: 2, without_permission: 1, sick: 3 },
    vaccines: [{ vaccine_type: "POLIO", received: true } as never],
    health_info: "Wears glasses.",
    dietary_habits: "Eats well.",
    version: 1,
    taken_at: null,
    central_updated_at: null,
    can_refresh: false,
    history: [],
  },
  formal_photo: { id: SHEET_FORMAL, name: "formal.webp" },
  main_photo: { id: SHEET_MAIN, name: "main.webp" },
  mtss: {
    foundational: [{ area: "Reading", band: "Core", tier: "Tier 2", focus_skill: "Fluency", progress_check: "Weekly" }],
    plan: [{ area: "Reading", tier: "Tier 2", strategies: "Paired reading", short_term_goal: "60 wpm" }],
    next_check_in: "2026-12-20",
  },
  pillars: [
    {
      pillar: ReportPillar.INTELLECT,
      activities: [
        {
          subject: { id: SHEET_MATH, name: "Mathematics" },
          homeroom_held: false,
          learning_focus: "Circles.",
          accomplishments: "Drew a circle.",
          areas_of_growth: "Speed.",
          classroom_support: "Extra time.",
          parental_support: "Practice.",
          closing: "",
          version: 1,
          can_write: false,
          photos: [{ id: SHEET_GALLERY, name: "circle.webp" }],
        },
      ],
    },
  ],
  events: [],
  ...extra,
});
