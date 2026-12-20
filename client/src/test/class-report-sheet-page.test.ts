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
import { schoolYear } from "#lib/stores/school-year.svelte.ts";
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

const { default: SheetPage } = await import("../routes/(app)/classes/[id]/monthly-report/students/[studentId]/guardian-view/+page.svelte");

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
    schoolYear.loaded = true;
    schoolYear.periodMonths = [];
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}/guardian-view?month=${MONTH}`);
    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok(sheet)] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("reads as a page: the student in the head, the focus of each subject, the parts with words, and the closing", async () => {
    render(SheetPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByText("Preview · This is what the family sees")).toBeInTheDocument();
    expect(screen.getByText("Mathematics: Circles and volume.", { exact: false })).toBeInTheDocument();
    // The Kop of the school, with the student on its left.
    expect(screen.getByRole("heading", { level: 1, name: "Monthly Report | Grade 1 Alpha | November 2026" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: SCHOOL_LETTERHEAD.NAME })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Highlights" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Positive Note" })).toHaveAttribute("href", "#positive-note");
    expect(screen.getByText("Good with circles.", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Your progress is clear, Ana!")).toBeInTheDocument();
    // A part with no words is left out rather than said empty.
    expect(screen.queryByText("Not written yet.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Mark as Read" })).toBeNull();
  });

  it("has the highlights of the student as a part, and lights the tab of the part a link names", async () => {
    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok({ ...sheet, highlights: "Ana led the song." })] });
    window.location.hash = "#learning-objectives";
    render(SheetPage);

    expect(await screen.findByText("Ana led the song.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Highlights" })).toHaveAttribute("href", "#highlights");
    expect(screen.getByRole("link", { name: "Learning Objectives" })).toHaveAttribute("aria-current", "location");
    expect(screen.getByRole("link", { name: "Learning Focus" })).not.toHaveAttribute("aria-current");
    window.location.hash = "";
  });

  it("names the student in the Kop and leaves the profile out of the page, even when the copy has one", async () => {
    mockApi({ [classReportSheetPath(CLASS_ID, MONTH, ANA)]: [ok({ ...sheet, profile: { birth_date: "2014-03-12", father: "Budi Lestari", mother: "Sari Lestari", father_phone: "0811", mother_phone: null, address: "Jl. Melati 1" } })] });
    render(SheetPage);
    expect((await screen.findAllByRole("heading", { name: "Ana Lestari" })).length).toBeGreaterThan(0);
    expect(screen.queryByText("STUDENT PROFILE")).toBeNull();
    expect(screen.queryByText("Budi Lestari")).toBeNull();
    expect(screen.queryByText("Jl. Melati 1")).toBeNull();
  });

  it("lists the objectives of each subject, numbered, with the level the student reached", async () => {
    render(SheetPage);
    await screen.findByRole("heading", { name: "Ana Lestari" });

    expect(screen.queryByRole("table")).toBeNull();
    // The level reads as its name, its number in the title; an objective not assessed shows no level.
    const circle = screen.getByText(/Identify parts of a circle/).closest("li")!;
    expect(within(circle).getByText("Thriving")).toHaveAttribute("title", "3 Thriving");
    const art = screen.getByText(/Identify surrealism art/).closest("li")!;
    expect(within(art).queryByTitle(/^\d /)).toBeNull();
  });

  it("downloads the PDF of the sheet, with no second way back to the document", async () => {
    render(SheetPage);
    await screen.findAllByRole("heading", { name: "Ana Lestari" });

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));

    expect(download).toHaveBeenCalledWith(classReportSheetPdfPath(CLASS_ID, MONTH, ANA));
    expect(screen.queryByRole("button", { name: "Back to Report" })).toBeNull();
  });
});

describe("the photos of the highlights of the month on the sheet", () => {
  const P1 = "b1000000-0000-4000-8000-000000000001";
  const P2 = "b1000000-0000-4000-8000-000000000002";
  const STUDENT = "a0000000-0000-4000-8000-000000000001";

  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}/guardian-view?month=${MONTH}`);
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

    await screen.findAllByRole("heading", { name: "Ana Lestari" });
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
