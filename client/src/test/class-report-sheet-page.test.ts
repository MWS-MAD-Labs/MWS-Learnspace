import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassReportStatus, ReportScale } from "#lib/constants/class-report.ts";
import { Gender } from "#lib/constants/academic.ts";
import { classReportPhotoPath, classReportSheetPath, classReportSheetPdfPath } from "#lib/constants/api.ts";
import { SCHOOL_LETTERHEAD } from "#lib/constants/school.ts";
import { sheetTables } from "#lib/utils/class-report-sheet.ts";
import type { ReportSheet } from "#lib/validation/class-report.ts";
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

const { default: SheetPage } = await import("../routes/(app)/classes/[id]/monthly-report/students/[studentId]/sheet/+page.svelte");

const MONTH = "2026-11";
const ANA = "a0000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const ART = "5a000000-0000-4000-8000-000000000002";
const O1 = "0b000000-0000-4000-8000-000000000001";
const O2 = "0b000000-0000-4000-8000-000000000002";
const sheet: ReportSheet = {
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: Gender.FEMALE },
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  month: MONTH,
  status: ClassReportStatus.DRAFT,
  subjects: [
    { subject: { id: MATH, name: "Mathematics" }, scale: ReportScale.EXPLORING, focus: "Circles and volume.", objectives: [{ id: O1, text: "Identify parts of a circle" }], highlight: "Good with circles.", levels: { [O1]: 3 } },
    { subject: { id: ART, name: "Art" }, scale: ReportScale.BEGINNER, focus: "", objectives: [{ id: O2, text: "Identify surrealism art" }], highlight: "", levels: {} },
  ],
  areas_of_growth: "Reads more.",
  goals_next_month: "",
  classroom_support: "Support.",
  parental_support: "Home.",
  closing: "Your progress is clear, Ana!",
  photos: [],
};

describe("the sheet of a student for the month", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}/sheet?month=${MONTH}`);
    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok(sheet)] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("has the Kop of the IEP once, the words of the teachers, and what is not written said so", async () => {
    render(SheetPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    // One head, the band of the school, at the top of the first page.
    expect(screen.getAllByRole("img", { name: SCHOOL_LETTERHEAD.NAME })).toHaveLength(1);
    expect(screen.getByText("Circles and volume.", { exact: false })).toBeInTheDocument();
    // The focus and the highlight of a subject are the cells of its row.
    const math = within(within(screen.getAllByRole("table")[0]!).getByRole("row", { name: /Mathematics/ }));
    expect(math.getByText("Circles and volume.", { exact: false })).toBeInTheDocument();
    expect(math.getByText("Good with circles.", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Your progress is clear, Ana!")).toBeInTheDocument();
    // Art has no focus, no highlight, and the goals are empty: each says so.
    expect(screen.getAllByText("Not written yet.").length).toBe(3);
  });

  it("has the profile of the student as the Mid Semester report has it, and none when the copy has none", async () => {
    const { unmount } = render(SheetPage);
    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.queryByText("STUDENT PROFILE")).toBeNull();
    unmount();

    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok({ ...sheet, profile: { birth_date: "2014-03-12", father: "Budi Lestari", mother: "Sari Lestari", father_phone: "0811", mother_phone: null, address: "Jl. Melati 1" } })] });
    render(SheetPage);
    expect(await screen.findByText("STUDENT PROFILE")).toBeInTheDocument();
    expect(screen.getByText("12 March 2014")).toBeInTheDocument();
    expect(screen.getByText("Budi Lestari")).toBeInTheDocument();
    expect(screen.getByText("Jl. Melati 1")).toBeInTheDocument();
  });

  it("has a table for each scale with the level of the student checked", async () => {
    render(SheetPage);
    await screen.findByRole("heading", { name: "Ana Lestari" });
    const first = within(screen.getAllByRole("table")[1]!);

    // The focus and highlight table, then a table of objectives for each scale.
    expect(screen.getAllByRole("table")).toHaveLength(3);
    expect(first.getByRole("columnheader", { name: "Thriving" })).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Identify parts of a circle/ })).getByLabelText("Thriving")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /Identify surrealism art/ })).queryByLabelText("Achieved")).toBeNull();
  });

  it("prints and downloads the PDF of the sheet, with no second way back to the document", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => undefined);
    render(SheetPage);

    await userEvent.click(await screen.findByRole("button", { name: "Print" }));
    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(screen.queryByRole("button", { name: "Back to Report" })).toBeNull();

    expect(print).toHaveBeenCalled();
    expect(download).toHaveBeenCalledWith(classReportSheetPdfPath(CLASS_ID, MONTH, ANA));
    expect(goto).not.toHaveBeenCalled();
  });
});

describe("the photos of the highlights of the month on the sheet", () => {
  const P1 = "b1000000-0000-4000-8000-000000000001";
  const P2 = "b1000000-0000-4000-8000-000000000002";
  const STUDENT = "a0000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}/sheet?month=${MONTH}`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("are the last page after the tables, two to a row with the main one across both, read from the path of the staff", async () => {
    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok({ ...sheet, photos: [{ id: P2, name: "b.jpg", is_main: false }, { id: P1, name: "a.jpg", is_main: true }] })] });
    const { container } = render(SheetPage);

    expect(await screen.findByRole("heading", { name: "Highlights of This Month" })).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: /\.jpg$/ }).map((image) => image.getAttribute("src"))).toEqual([classReportPhotoPath(CLASS_ID, MONTH, STUDENT, P1), classReportPhotoPath(CLASS_ID, MONTH, STUDENT, P2)]);
    expect(container.querySelector(".photos li.main img")?.getAttribute("alt")).toBe("a.jpg");
  });

  it("have no section when there is none", async () => {
    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok(sheet)] });
    render(SheetPage);

    await screen.findByRole("heading", { name: "Ana Lestari" });
    expect(screen.queryByRole("heading", { name: "Highlights of This Month" })).toBeNull();
  });
});

describe("the tables of objectives of a sheet", () => {
  it("are one for each scale, the first levels first, and a subject with no objective has no row", () => {
    const tables = sheetTables({ ...sheet, subjects: [...sheet.subjects, { subject: { id: "x", name: "Empty" }, scale: ReportScale.EXPLORING, focus: "", objectives: [], highlight: "", levels: {} }] });
    expect(tables.map((table) => [table.scale, table.levels[0], table.subjects.map((subject) => subject.name)])).toEqual([
      ["EXPLORING", "Exploring", ["Mathematics"]],
      ["BEGINNER", "Beginner", ["Art"]],
    ]);
    expect(tables[0]!.subjects[0]!.objectives[0]!.level).toBe(3);
    expect(tables[1]!.subjects[0]!.objectives[0]!.level).toBeNull();
  });
});
