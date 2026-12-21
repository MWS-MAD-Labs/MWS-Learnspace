import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { mockApi, ok } from "./academic-fixtures.ts";


const { default: Page } = await import("../routes/(app)/report-subjects/+page.svelte");

const GRADE = "9a000000-0000-4000-8000-000000000001";
const UNIT = "1a000000-0000-4000-8000-000000000001";
const GARDENING = "5a000000-0000-4000-8000-000000000001";
const COOKING = "5a000000-0000-4000-8000-000000000002";
const WORK_HABITS = "5a000000-0000-4000-8000-000000000003";
const GSC = "6a000000-0000-4000-8000-000000000001";
const AREA = "6a000000-0000-4000-8000-000000000002";

const subjects = [
  { id: GARDENING, name: "Gardening & Farming", scale: "BEGINNER", pillar: "NATURALISTIC_ABILITY" },
  { id: COOKING, name: "Cooking", scale: "BEGINNER", pillar: "PRACTICAL_SKILLS" },
  { id: WORK_HABITS, name: "Work Habits", scale: "BEGINNER", pillar: null },
];
const gsc = { id: GSC, subject_id: "7a000000-0000-4000-8000-000000000001", name: "GSC", scale: "BEGINNER", position: 0, subjects: [{ id: COOKING, name: "Cooking", pillar: "PRACTICAL_SKILLS" }, { id: GARDENING, name: "Gardening & Farming", pillar: "NATURALISTIC_ABILITY" }] };
const area = { id: AREA, subject_id: "7a000000-0000-4000-8000-000000000002", name: "I. Social-Emotional Development", scale: "EXPLORING", position: 1, subjects: [] };
const setup = (sections: unknown[] = []) => ({
  subjects: subjects.map(({ id, name }) => ({ id, name })),
  units: [{ id: UNIT, name: "Elementary", phases: [], chains: [] }],
  grades: [{ id: GRADE, name: "Grade 6", unit: { id: UNIT, name: "Elementary" }, from_central: true, subjects, sections }],
});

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

  // Monthly Sections is off in Report Setup: the Monthly flow does not use it, and the saved sections stay on the server.
  it("is not shown in Report Setup, even to someone who manages reports, while the grade has sections", async () => {
    mockApi({ [ApiPath.GRADES]: [ok(setup([gsc, area]))] });
    render(Page);

    expect(await screen.findByRole("heading", { name: "Subjects · Grade 6" })).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Sections of the Monthly report of the grade" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add Section" })).toBeNull();
    expect(screen.queryByText("No sections: every subject is its own part of the Monthly report.")).toBeNull();
  });
});
