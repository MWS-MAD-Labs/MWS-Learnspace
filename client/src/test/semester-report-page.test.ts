import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, midReportOverviewPath, midReportPath, midReportPublicationsPath, midReportStudentPath } from "#lib/constants/api.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: ClassPage } = await import("../routes/(app)/classes/[id]/semester/+page.svelte");
const { default: StudentPage } = await import("../routes/(app)/classes/[id]/semester/students/[studentId]/+page.svelte");

const YEAR = validAcademicYear();
const SEMESTER = YEAR.semesters[0]!.id;
const SECOND = YEAR.semesters[1]!.id;
const ANA = "a0000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-0000000000e1";
const KIND = PeriodKind.SEMESTER;
const klass = validClass({ academic_year_id: YEAR.id });
const review = { can_send: false, can_submit: false, can_review: false, not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const report = {
  id: "d0000000-0000-4000-8000-000000000001",
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  semester: { id: SEMESTER, name: "Semester 1", position: 1, start_date: "2026-07-01", mid_date: "2026-12-18", period_end: "2026-12-18", kind: "SEMESTER" },
  status: "DRAFT",
  version: 1,
  pillars: [{ pillar: "INTELLECT", activities: [{ subject: { id: MATH, name: "Math" }, homeroom_held: false, can_write: true, learning_focus: "", version: 1, source: "SUBJECT_TEACHER", writers: [{ person_id: "p1", name: "Teacher One" }] }] }],
  ...review,
};
const overview = { activities: [{ id: MATH, name: "Math", pillar: "INTELLECT" }], students: [{ id: ANA, nis: "1001", full_name: "Ana Lestari", nick_name: "Ana", activities: { [MATH]: "PARTIAL" }, photos: { formal: false, signature: false, gallery: {} } }] };
const around = { [ApiPath.CLASSES]: [ok([klass])], [ApiPath.ACADEMIC_YEARS]: [ok([YEAR])] };

describe("the Semester Report tab of a class", () => {
  beforeEach(() => {
    // A day of the second semester, so both semesters have begun and are offered, whatever the day of the run.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-05T03:00:00Z"));
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE] };
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/semester?semester=${SEMESTER}&view=report`);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    goto.mockReset();
  });

  it("reads the report by the address of the Semester report, and links each student to the document under /semester", async () => {
    const fetchMock = mockApi({ ...around, [midReportPath(CLASS_ID, SEMESTER, KIND)]: [ok(report)], [midReportOverviewPath(CLASS_ID, SEMESTER, KIND)]: [ok(overview)] });
    render(ClassPage);

    expect(await screen.findByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/semester/students/${ANA}?semester=${SEMESTER}`);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/semester-reports/") && !String(url).includes("/mid-semester-reports/"))).toBe(true);
    expect(screen.getByText("0/6")).toBeInTheDocument();
  });

  it("steps to every semester of the year, also one with no mid semester date", async () => {
    const noMid = { ...YEAR, semesters: [YEAR.semesters[0]!, { ...YEAR.semesters[1]!, half_end_date: null }] };
    mockApi({ [ApiPath.CLASSES]: [ok([klass])], [ApiPath.ACADEMIC_YEARS]: [ok([noMid])], [midReportPath(CLASS_ID, SEMESTER, KIND)]: [ok(report)], [midReportOverviewPath(CLASS_ID, SEMESTER, KIND)]: [ok(overview)] });
    render(ClassPage);

    await screen.findByRole("link", { name: "Ana Lestari" });
    await userEvent.click(screen.getByRole("button", { name: "Next Semester" }));
    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/semester?semester=${SECOND}&view=report`, { replaceState: true });
  });

  it("opens the document of a student by the Semester paths", async () => {
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/semester/students/${ANA}?semester=${SEMESTER}`);
    const student = {
      student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" },
      class_label: "Grade 1 Alpha",
      student_words: { nick_name: "Ana", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] },
      semester: { id: SEMESTER, name: "Semester 1", position: 1, kind: "SEMESTER" },
      status: "DRAFT",
      can_write: false,
      health: { height_cm: 150, weight_kg: 40, bmi: 17.8, measures_known: true, attendance: { with_permission: 1, without_permission: 0, sick: 2 }, vaccines: [{ vaccine_type: "POLIO", received: true }], health_info: "Wears glasses.", dietary_habits: "" },
      formal_photo: null,
      main_photo: null,
      can_write_main_photo: false,
      mtss: { foundational: [], plan: [], next_check_in: "2026-12-04" },
      pillars: [],
    };
    mockApi({
      ...around,
      [midReportPath(CLASS_ID, SEMESTER, KIND)]: [ok(report)],
      [midReportOverviewPath(CLASS_ID, SEMESTER, KIND)]: [ok(overview)],
      [midReportStudentPath(CLASS_ID, SEMESTER, ANA, KIND)]: [ok(student)],
      [midReportPublicationsPath(CLASS_ID, SEMESTER, ANA, KIND)]: [ok({ items: [] })],
    });
    render(StudentPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Semesters" })).toBeInTheDocument();
  });
});
