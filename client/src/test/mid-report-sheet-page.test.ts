import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { midReportSheetPdfPath, midReportSheetPreviewPath, midReportStudentPath } from "#lib/constants/api.ts";
import { session } from "#lib/stores/session.svelte.ts";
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

const { default: SheetPage } = await import("../routes/(app)/classes/[id]/mid-semester/students/[studentId]/sheet/+page.svelte");

const ANA = "a0000000-0000-4000-8000-000000000001";
const SEMESTER = "5e000000-0000-4000-8000-000000000001";
const student = {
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

describe("the page that shows the Mid Semester PDF of a student", () => {
  beforeEach(() => {
    session.user = validMe();
    goto.mockReset();
    download.mockReset();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester/students/${ANA}/sheet?semester=${SEMESTER}`);
    mockApi({ [midReportStudentPath(CLASS_ID, SEMESTER, ANA)]: [ok(student)] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the PDF in the page, and keeps it with Download", async () => {
    render(SheetPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByTitle("Mid Semester report of the student")).toHaveAttribute("src", midReportSheetPreviewPath(CLASS_ID, SEMESTER, ANA));
    expect(midReportSheetPreviewPath(CLASS_ID, SEMESTER, ANA)).toContain("?inline=1#toolbar=0");

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(download).toHaveBeenCalledWith(midReportSheetPdfPath(CLASS_ID, SEMESTER, ANA));
  });

  it("prints what the frame shows", async () => {
    render(SheetPage);
    const frame = (await screen.findByTitle("Mid Semester report of the student")) as HTMLIFrameElement;
    const print = vi.fn();
    Object.defineProperty(frame, "contentWindow", { value: { print } });

    await userEvent.click(screen.getByRole("button", { name: "Print" }));

    expect(print).toHaveBeenCalled();
  });

  it("goes back to the report of the student", async () => {
    render(SheetPage);
    await userEvent.click(await screen.findByRole("button", { name: "Back to Report" }));

    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}`);
  });
});
