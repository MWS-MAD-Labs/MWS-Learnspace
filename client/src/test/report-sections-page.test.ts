import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { ApiPath, gradeReportSectionsOrderPath, gradeReportSectionsPath, reportSectionPath } from "#lib/constants/api.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: Page } = await import("../routes/(app)/report-subjects/+page.svelte");

const GRADE = "9a000000-0000-4000-8000-000000000001";
const UNIT = "1a000000-0000-4000-8000-000000000001";
const GARDENING = "5a000000-0000-4000-8000-000000000001";
const COOKING = "5a000000-0000-4000-8000-000000000002";
const WORK_HABITS = "5a000000-0000-4000-8000-000000000003";
const GSC = "6a000000-0000-4000-8000-000000000001";
const AREA = "6a000000-0000-4000-8000-000000000002";

const subjects = [
  { id: GARDENING, name: "Gardening & Farming", scale: "BEGINNER", by_religion: false, pillar: "NATURALISTIC_ABILITY" },
  { id: COOKING, name: "Cooking", scale: "BEGINNER", by_religion: false, pillar: "PRACTICAL_SKILLS" },
  { id: WORK_HABITS, name: "Work Habits", scale: "BEGINNER", by_religion: false, pillar: null },
];
const gsc = { id: GSC, subject_id: "7a000000-0000-4000-8000-000000000001", name: "GSC", scale: "BEGINNER", by_religion: false, position: 0, subjects: [{ id: COOKING, name: "Cooking", pillar: "PRACTICAL_SKILLS" }, { id: GARDENING, name: "Gardening & Farming", pillar: "NATURALISTIC_ABILITY" }] };
const area = { id: AREA, subject_id: "7a000000-0000-4000-8000-000000000002", name: "I. Social-Emotional Development", scale: "EXPLORING", by_religion: false, position: 1, subjects: [] };
const setup = (sections: unknown[] = []) => ({
  subjects: subjects.map(({ id, name }) => ({ id, name })),
  units: [{ id: UNIT, name: "Elementary", phases: [], chains: [] }],
  grades: [{ id: GRADE, name: "Grade 6", unit: { id: UNIT, name: "Elementary" }, from_central: true, subjects, sections }],
});
const calls = (fetchMock: ReturnType<typeof mockApi>, method: string) => (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);
const bodyOf = (fetchMock: ReturnType<typeof mockApi>, method: string) => JSON.parse(String(calls(fetchMock, method).at(-1)![1]!.body));

describe("the Monthly Sections of a grade in Report Setup", () => {
  let ask: MockInstance<typeof confirm.ask>;
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE] };
    ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
  });
  afterEach(() => {
    ask.mockRestore();
    vi.unstubAllGlobals();
  });

  it("says every subject is its own part while the grade has no section", async () => {
    mockApi({ [ApiPath.GRADES]: [ok(setup())] });
    render(Page);

    expect(await screen.findByText("No sections: every subject is its own part of the Monthly report.")).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Sections of the Monthly report of the grade" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Section" })).toHaveTextContent("Add");
  });

  it("lists the sections in order with what each covers, a section with no subject written by the homeroom teachers", async () => {
    mockApi({ [ApiPath.GRADES]: [ok(setup([gsc, area]))] });
    render(Page);

    const table = await screen.findByRole("table", { name: "Sections of the Monthly report of the grade" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell")[0]!.textContent?.trim())).toEqual(["GSC", "I. Social-Emotional Development"]);
    expect(within(rows[1]!).getByText("Homeroom")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Exploring Scale")).toBeInTheDocument();

    await userEvent.click(within(rows[0]!).getByRole("button", { name: "2" }));
    const list = screen.getByRole("dialog", { name: "Subjects Covered: GSC" });
    expect(within(list).getByText("Gardening & Farming")).toBeInTheDocument();
    expect(within(list).getByText("Cooking")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move Up: GSC" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Down: I. Social-Emotional Development" })).toBeDisabled();
  });

  it("adds a section with a name of its own, a scale, and the subjects ticked under their pillars", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup([area]))], [gradeReportSectionsPath(GRADE)]: [{ status: 201, body: { data: [area, { ...gsc, position: 1 }] } }] });
    render(Page);
    await userEvent.click(await screen.findByRole("button", { name: "Add Section" }));
    const dialog = screen.getByRole("dialog", { name: "Add Section" });

    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    expect(within(dialog).getByText(`0/${LIMITS.REPORT_SECTION_NAME_MAX}`)).toBeInTheDocument();
    // The subjects of the grade in one table, by pillar, those with none last.
    const rows = within(within(dialog).getByRole("table", { name: "Subjects Covered" })).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").slice(1).map((cell) => cell.textContent?.trim()))).toEqual([
      ["Cooking", "Practical Skills"],
      ["Gardening & Farming", "Naturalistic Ability"],
      ["Work Habits", "Other Subjects"],
    ]);
    expect(within(dialog).queryByRole("searchbox")).not.toBeInTheDocument();

    // A name another section has is refused before it is sent.
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Name/ }), "i. social-emotional development");
    expect(within(dialog).getByText("Another section of this grade has this name.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.clear(within(dialog).getByRole("textbox", { name: /Name/ }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Name/ }), "GSC");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Covered: Gardening & Farming" }));
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Covered: Cooking" }));

    expect(within(dialog).getByText(/· 2 covered/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(bodyOf(fetchMock, "POST")).toEqual({ name: "GSC", scale: "BEGINNER", by_religion: false, subject_ids: [GARDENING, COOKING] });
    expect(screen.queryByRole("dialog", { name: "Add Section" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Edit Section: GSC" })).toBeInTheDocument();
  });

  it("searches and pages the subjects of a grade that has many, and keeps what was ticked on another page", async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ id: `5b000000-0000-4000-8000-0000000000${String(index + 10)}`, name: `Subject ${String(index + 10)}`, scale: "BEGINNER", by_religion: false, pillar: "INTELLECT" }));
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok({ ...setup(), grades: [{ ...setup().grades[0], subjects: many }] })], [gradeReportSectionsPath(GRADE)]: [{ status: 201, body: { data: [] } }] });
    render(Page);
    await userEvent.click(await screen.findByRole("button", { name: "Add Section" }));
    const dialog = screen.getByRole("dialog", { name: "Add Section" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Name/ }), "Intellect");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Covered: Subject 10" }));

    await userEvent.type(within(dialog).getByRole("searchbox", { name: "Search subjects" }), "Subject 21");
    expect(within(dialog).queryByRole("checkbox", { name: "Covered: Subject 10" })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("checkbox", { name: "Covered: Subject 21" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(bodyOf(fetchMock, "POST").subject_ids).toEqual([many[0]!.id, many[11]!.id]);
  });

  it("changes a section only once something changed", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup([gsc]))], [reportSectionPath(GSC)]: [ok([{ ...gsc, by_religion: true }])] });
    render(Page);
    await userEvent.click(await screen.findByRole("button", { name: "Edit Section: GSC" }));
    const dialog = screen.getByRole("dialog", { name: "Edit Section" });
    expect(within(dialog).getByRole("textbox", { name: /Name/ })).toHaveValue("GSC");
    expect(within(dialog).getByRole("checkbox", { name: "Covered: Cooking" })).toBeChecked();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();

    await userEvent.click(within(dialog).getByRole("checkbox", { name: "By Religion" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(bodyOf(fetchMock, "PUT")).toEqual({ name: "GSC", scale: "BEGINNER", by_religion: true, subject_ids: [COOKING, GARDENING] });
  });

  it("moves a section and sends the whole order", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup([gsc, area]))], [gradeReportSectionsOrderPath(GRADE)]: [ok([{ ...area, position: 0 }, { ...gsc, position: 1 }])] });
    render(Page);
    await userEvent.click(await screen.findByRole("button", { name: "Move Down: GSC" }));

    expect(bodyOf(fetchMock, "PUT")).toEqual({ ids: [AREA, GSC] });
    expect(await screen.findByRole("button", { name: "Move Up: GSC" })).toBeEnabled();
  });

  it("asks before taking a section out, and sends nothing on No", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup([gsc]))], [reportSectionPath(GSC)]: [ok([])] });
    render(Page);
    ask.mockResolvedValueOnce(false);
    await userEvent.click(await screen.findByRole("button", { name: "Remove Section: GSC" }));
    expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Remove Section", confirmLabel: "Remove" }));
    expect(calls(fetchMock, "DELETE")).toHaveLength(0);

    await userEvent.click(screen.getByRole("button", { name: "Remove Section: GSC" }));
    expect(calls(fetchMock, "DELETE")).toHaveLength(1);
    expect(await screen.findByText("No sections: every subject is its own part of the Monthly report.")).toBeInTheDocument();
  });
});
