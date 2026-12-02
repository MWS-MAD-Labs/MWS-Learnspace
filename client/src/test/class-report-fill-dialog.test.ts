import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classReportFillPath, classReportStudentPath, classReportTextsPath } from "#lib/constants/api.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const { default: ReportFillButton } = await import("#lib/components/class-report/ReportFillButton.svelte");

const CLASS = "7c1e0000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const OBJECTIVE = "0b000000-0000-4000-8000-000000000001";
const student = {
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" }, class_label: "Grade 1", grade_id: null, student_words: { nick_name: "Ana", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] }, month: "2026-11", status: "DRAFT", areas_of_growth: "", goals_next_month: "", classroom_support: "", parental_support: "", closing: "", version: 0, can_write: false, photos: [],
  subjects: [{ subject: { id: MATH, name: "Mathematics" }, scale: "EXPLORING", objectives: [{ id: OBJECTIVE, text: "Circles" }], highlight: "", levels: { [OBJECTIVE]: 3 }, version: 0, can_write: true }],
};

afterEach(() => {
  toast.clear();
  cleanup();
  vi.restoreAllMocks();
});

describe("the dialog that fills a class from Narrative Texts", () => {
  it("reads the students, shows what would be written, and sends it only when confirmed", async () => {
    const fetchMock = mockApi({
      [classReportTextsPath("MONTHLY")]: [ok({ items: [{ kind: "MONTHLY", field: "highlight", level: 3, subject_id: null, text: "{nick_name} did well.", version: 1 }] })],
      [classReportStudentPath(CLASS, "2026-11", ANA)]: [ok(student)],
      [classReportFillPath(CLASS, "2026-11")]: [ok({ filled: 1, skipped: [] })],
    });
    const onfilled = vi.fn();
    render(ReportFillButton, { classId: CLASS, source: { kind: "MONTHLY", month: "2026-11" }, studentIds: () => [ANA], onfilled });

    await userEvent.click(screen.getByRole("button", { name: "Fill From Narrative Texts" }));
    expect(await screen.findByText(/1 part will be filled for 1 student/)).toBeInTheDocument();
    expect(screen.queryByText(/Mathematics: Highlight/)).toBeNull();
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "POST")).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Fill" }));
    await vi.waitFor(() => expect(onfilled).toHaveBeenCalled());
    const post = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ entries: [{ student_id: ANA, subject_id: MATH, field: "highlight", text: "Ana did well." }] });
  });

  it("has nothing to confirm when every part is written or has no text", async () => {
    mockApi({
      [classReportTextsPath("MONTHLY")]: [ok({ items: [] })],
      [classReportStudentPath(CLASS, "2026-11", ANA)]: [ok(student)],
    });
    render(ReportFillButton, { classId: CLASS, source: { kind: "MONTHLY", month: "2026-11" }, studentIds: () => [ANA], onfilled: vi.fn() });

    await userEvent.click(screen.getByRole("button", { name: "Fill From Narrative Texts" }));

    expect(await screen.findByText(/Nothing to fill/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fill" })).toBeDisabled();
    expect(screen.getByText("No Narrative Text for it yet")).toBeInTheDocument();
  });
});
