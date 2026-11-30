import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classReportSheetPath, midReportGuardianPdfPath, midReportGuardianPreviewPath, midReportStudentPath } from "#lib/constants/api.ts";
import { ClassReportStatus, ReportScale } from "#lib/constants/class-report.ts";
import { Gender } from "#lib/constants/academic.ts";
import { session } from "#lib/stores/session.svelte.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";

const { goto, download } = vi.hoisted(() => ({ goto: vi.fn(), download: vi.fn() }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("#lib/utils/download.ts", () => ({ downloadFromUrl: download }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: MidView } = await import("../routes/(app)/classes/[id]/mid-semester/students/[studentId]/guardian-view/+page.svelte");
const { default: MonthlyView } = await import("../routes/(app)/classes/[id]/monthly-report/students/[studentId]/guardian-view/+page.svelte");

const ANA = "a0000000-0000-4000-8000-000000000001";
const SEMESTER = "5e000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const O1 = "0b000000-0000-4000-8000-000000000001";

const midStudent = {
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" },
  class_label: "Grade 1 Alpha",
  student_words: { nick_name: "Ana", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] },
  semester: { id: SEMESTER, name: "Semester 1", position: 1 },
  status: "DRAFT",
  can_write: false,
  health: { height_cm: null, weight_kg: null, bmi: null, measures_known: false, attendance: { with_permission: 0, without_permission: 0, sick: 0 }, vaccines: [], health_info: "", dietary_habits: "" },
  formal_photo: null,
  main_photo: null,
  can_write_main_photo: false,
  mtss: { foundational: [], plan: [], next_check_in: null },
  pillars: [],
};
const sheet: ReportSheet = {
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: Gender.FEMALE },
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  month: "2026-11",
  status: ClassReportStatus.DRAFT,
  subjects: [{ subject: { id: MATH, name: "Mathematics" }, scale: ReportScale.EXPLORING, focus: "Circles.", objectives: [{ id: O1, text: "Parts of a circle" }], highlight: "Good.", levels: { [O1]: 3 } }],
  areas_of_growth: "Reads more.",
  goals_next_month: "",
  classroom_support: "Support.",
  parental_support: "Home.",
  closing: "Well done, Ana!",
  photos: [],
};

describe("the report as the family sees it, for the staff", () => {
  beforeEach(() => {
    session.user = validMe();
    goto.mockReset();
    download.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the Mid Semester PDF without the mark of a draft, keeps it with Download, and goes back to the report", async () => {
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester/students/${ANA}/guardian-view?semester=${SEMESTER}`);
    mockApi({ [midReportStudentPath(CLASS_ID, SEMESTER, ANA)]: [ok(midStudent)] });
    render(MidView);

    expect(await screen.findByTitle("Mid Semester report as the family sees it")).toHaveAttribute("src", midReportGuardianPreviewPath(CLASS_ID, SEMESTER, ANA));
    expect(midReportGuardianPreviewPath(CLASS_ID, SEMESTER, ANA)).toContain("family=1");
    expect(screen.getByText(/how the family sees the report/i)).toBeInTheDocument();
    // The family reads and marks nothing here, and the frame is printed by its own viewer.
    expect(screen.queryByRole("button", { name: "Mark as Read" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Print" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(download).toHaveBeenCalledWith(midReportGuardianPdfPath(CLASS_ID, SEMESTER, ANA));
    await userEvent.click(screen.getByRole("button", { name: "Back to Report" }));
    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}`);
  });

  it("shows the monthly sheet for the family, not marked a draft, with nothing to mark as read", async () => {
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}/guardian-view?month=2026-11`);
    mockApi({ [classReportSheetPath(CLASS_ID, "2026-11", ANA)]: [ok(sheet)] });
    render(MonthlyView);

    expect((await screen.findAllByRole("heading", { name: "Ana Lestari" })).length).toBe(2);
    expect(screen.getByText("Well done, Ana!")).toBeInTheDocument();
    expect(screen.queryByText(/Draft/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as Read" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Back to Report" }));
    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=2026-11`);
  });
});
