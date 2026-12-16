import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import SubjectCard from "#lib/components/class-report/SubjectCard.svelte";
import { midCards, monthlyCards, type SubjectCardData } from "#lib/utils/subject-cards.ts";

const MATH = "5a000000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";

const monthlyOverview = { month: "2026-11", status: "DRAFT", subjects: [], students: [{ id: ANA, full_name: "Ana Lestari", subjects: { [MATH]: "DONE" } }, { id: BUDI, full_name: "Budi Santoso", subjects: { [MATH]: "EMPTY" } }] } as never;
const midOverview = { activities: [], students: [{ id: ANA, full_name: "Ana Lestari", activities: { [MATH]: "DONE" } }, { id: BUDI, full_name: "Budi Santoso", activities: { [MATH]: "EMPTY" } }] } as never;
const writers = [{ person_id: "p1", name: "Rina Wulan" }];

describe("the cards of the subjects of a class report", () => {
  it("builds the same card for the month and for the semester, with a scale only where the report marks on one", () => {
    const section = { subject: { id: MATH, name: "Mathematics", pillar: "INTELLECT" }, homeroom_held: false, scale: "EXPLORING", focus: "Circles", objectives: [{ id: "o", text: "x" }], version: 1, source: "SUBJECT_TEACHER", writers, can_write: true } as never;
    const [month] = monthlyCards([section], monthlyOverview, "c1");
    const [mid] = midCards([{ pillar: "INTELLECT", activities: [{ subject: { id: MATH, name: "Mathematics" }, homeroom_held: false, can_write: true, learning_focus: "", version: 1, source: "SUBJECT_TEACHER", writers }] }] as never, midOverview, "c1", "s1");

    expect(month!.scale?.levels).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect(month!.ready).toEqual({ label: "Focus Saved", ok: true });
    expect(mid!.scale).toBeNull();
    expect(mid!.ready).toEqual({ label: "Focus Not Saved", ok: false });
    expect(month!.progress).toMatchObject({ done: 1, total: 2, openStudentId: BUDI, openStudentName: "Budi Santoso" });
    expect(month!.hrefOf(BUDI)).toBe(`/classes/c1/monthly-report/students/${BUDI}?month=2026-11#report-subject-${MATH}`);
    expect(mid!.hrefOf(BUDI)).toBe(`/classes/c1/mid-semester/students/${BUDI}?semester=s1#mid-activity-${MATH}`);
  });
});

describe("where a card leads", () => {
  const section = (pillar: string) => ({ subject: { id: MATH, name: "Mathematics", pillar }, homeroom_held: false, scale: "EXPLORING", focus: "", objectives: [], version: 1, source: "SUBJECT_TEACHER", writers, can_write: true }) as never;
  const approved = { ...(monthlyOverview as object), narrative_approved: true } as never;

  it("leads a subject the narrative writes to the narrative, before and after it is approved", () => {
    expect(monthlyCards([section("INTELLECT")], monthlyOverview, "c1")[0]!.narrativeHref).toBe(`/classes/c1/monthly-report?month=2026-11&section=${MATH}&view=narrative`);
    expect(monthlyCards([section("INTELLECT")], approved, "c1")[0]!.narrativeHref).toBe(`/classes/c1/monthly-report?month=2026-11&section=${MATH}&view=narrative`);
  });

  it("leads every pillar, including Passion, to Narrative", () => {
    for (const pillar of ["PASSION", "INTELLECT", null]) {
      const [card] = monthlyCards([section(pillar as string)], monthlyOverview, "c1");
      expect(card!.narrativeHref).toBe(`/classes/c1/monthly-report?month=2026-11&section=${MATH}&view=narrative`);
    }
  });
});

describe("the card of a subject", () => {
  const card = (overrides: Partial<SubjectCardData> = {}): SubjectCardData => ({
    id: MATH,
    name: "Mathematics",
    pillar: null,
    can_write: false,
    homeroom_held: false,
    ready: { label: "Learning Focus", ok: false },
    scale: null,
    writers,
    progress: { done: 0, partial: 0, total: 12, openStudentId: ANA, openStudentName: "Ana Lestari" },
    hrefOf: (id) => `/to/${id}`,
    linkLabels: { write: "Write for", open: "Open" },
    narrativeHref: null,
    ...overrides,
  });

  it("has the way to where it is written only for the one who writes it", () => {
    const { unmount } = render(SubjectCard, { card: card(), writtenBy: "Written by", idPrefix: "t" });
    expect(screen.queryByRole("link")).toBeNull();
    unmount();

    render(SubjectCard, { card: card({ can_write: true }), writtenBy: "Written by", idPrefix: "t" });
    expect(screen.getByRole("link", { name: "Write for Ana Lestari" })).toHaveAttribute("href", `/to/${ANA}`);
  });

  it("names two writers and counts the rest", () => {
    const many = ["A One", "B Two", "C Three", "D Four"].map((name) => ({ person_id: name, name }));
    render(SubjectCard, { card: card({ writers: many }), writtenBy: "Written by", idPrefix: "t" });

    expect(screen.getByText("A One")).toBeInTheDocument();
    expect(screen.queryByText("C Three")).toBeNull();
    expect(screen.getByRole("button", { name: "+2" })).toBeInTheDocument();
  });
});
