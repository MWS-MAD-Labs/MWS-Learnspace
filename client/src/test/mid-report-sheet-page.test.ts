import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { midReportPhotoPath, midReportSheetPath, midReportSheetPdfPath } from "#lib/constants/api.ts";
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
const activity = (extra = {}) => ({
  subject: { id: "5b000000-0000-4000-8000-000000000001", name: "Dance" },
  learning_focus: "Basic steps.",
  accomplishments: "Moves well.",
  areas_of_growth: "",
  classroom_support: "Practice.",
  parental_support: "Home.",
  closing: "Keep going, Ana!",
  version: 1,
  can_write: false,
  photos: [{ id: "6c000000-0000-4000-8000-000000000001", name: "stage.webp" }],
  ...extra,
});
const sheet = {
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana" },
  class: { name: "Grade 1 Alpha", label: "Grade 1 - Alpha" },
  semester: { id: SEMESTER, name: "Semester 1", position: 1 },
  status: "DRAFT",
  profile: { birth_date: "2018-08-09", father: "Rano", mother: "Ayu", phone: "0813", address: "Jakarta" },
  health: { height_cm: 150, weight_kg: 40, bmi: 17.8, measures_known: true, attendance: { with_permission: 1, without_permission: 0, sick: 2 }, vaccines: [{ vaccine_type: "POLIO", received: true }, { vaccine_type: "BCG", received: false }], health_info: "Wears glasses.", dietary_habits: "" },
  main_photo: { id: "7d000000-0000-4000-8000-000000000001", name: "ana.webp" },
  mtss: { foundational: [{ area: "Numeracy", band: "Below Grade Level", tier: "Tier 3", focus_skill: "Word problems", progress_check: "Weekly" }], plan: [{ area: "Numeracy", tier: "Tier 3", strategies: "Number Talks", short_term_goal: "Reach 80%" }], next_check_in: "2026-12-04" },
  pillars: [{ pillar: "PASSION", activities: [activity()] }],
};

describe("the page that shows the Mid Semester PDF of a student", () => {
  beforeEach(() => {
    session.user = validMe();
    goto.mockReset();
    download.mockReset();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/mid-semester/students/${ANA}/sheet?semester=${SEMESTER}`);
    mockApi({ [midReportSheetPath(CLASS_ID, SEMESTER, ANA)]: [ok(sheet)] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the report as the sheet of the school: profile, health, the activity with its words and photo, and the MTSS", async () => {
    render(SheetPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByText("Rano")).toBeInTheDocument();
    expect(screen.getByText("Wears glasses.")).toBeInTheDocument();
    expect(screen.getByText("150 cm")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Passion: Dance" })).toBeInTheDocument();
    expect(screen.getByText("Moves well.")).toBeInTheDocument();
    expect(screen.getByText("Keep going, Ana!")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "stage.webp" })).toHaveAttribute("src", midReportPhotoPath(CLASS_ID, SEMESTER, ANA, "5b000000-0000-4000-8000-000000000001", "6c000000-0000-4000-8000-000000000001"));
    expect(screen.getByText("Word problems")).toBeInTheDocument();
    expect(screen.getAllByText("Not written yet.").length).toBeGreaterThan(0);
  });

  it("prints the sheet and keeps the PDF of the school with Download", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(SheetPage);

    await userEvent.click(await screen.findByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(download).toHaveBeenCalledWith(midReportSheetPdfPath(CLASS_ID, SEMESTER, ANA));
  });

  it("goes back to the report of the student", async () => {
    render(SheetPage);
    await userEvent.click(await screen.findByRole("button", { name: "Back to Report" }));

    expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/mid-semester/students/${ANA}?semester=${SEMESTER}`);
  });
});
