import { render, screen, within, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { ApiPath, gradeSubjectsPath, subjectMergePath, unitReportScalePath, unitScaleLevelsPath, unitSubjectScalesPath, unitReviewCandidatesPath, unitReviewChainPath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { mockApi, ok } from "./academic-fixtures.ts";


const { default: Page } = await import("../routes/(app)/report-subjects/+page.svelte");
const { default: PhasesPage } = await import("../routes/(app)/report-subjects/review-phases/+page.svelte");
const { default: LevelsPage } = await import("../routes/(app)/report-subjects/levels/+page.svelte");

const GRADE = "9a000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const ART = "5a000000-0000-4000-8000-000000000002";
const UNIT = "1a000000-0000-4000-8000-000000000001";
const ANA = "2a000000-0000-4000-8000-000000000001";
const BUDI = "2a000000-0000-4000-8000-000000000002";
const setup = (chosen: { id: string; name: string; scale: string }[] = []) => ({
  subjects: [{ id: ART, name: "Art" }, { id: MATH, name: "Mathematics" }],
  units: [{ id: UNIT, name: "Elementary", phases: [], chains: [] }],
  grades: [{ id: GRADE, name: "Grade 1", unit: { id: UNIT, name: "Elementary" }, subjects: chosen }],
});
const putBody = (fetchMock: ReturnType<typeof mockApi>) => {
  const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "PUT")!;
  return JSON.parse(String(call[1]!.body));
};

describe("the report subjects page", () => {
  // Every save asks first; the tests answer yes unless they say otherwise.
  let ask: MockInstance<typeof confirm.ask>;
  beforeEach(() => {
    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ, Permission.REPORT_MANAGE] };
    ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
  });
  afterEach(() => {
    ask.mockRestore();
    vi.unstubAllGlobals();
  });

  it("lists the grades by unit with their subject count, every subject with the ones of the grade ticked and their scale, and Save off until something changes", async () => {
    mockApi({ [ApiPath.GRADES]: [ok(setup([{ id: MATH, name: "Mathematics", scale: "EXPLORING" }]))] });
    render(Page);

    expect(await screen.findByRole("checkbox", { name: "In Report: Mathematics" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "In Report: Art" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: /Exploring Scale/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Subjects" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel Changes" })).toBeDisabled();
    expect(within(screen.getByRole("navigation", { name: "Grades" })).getByRole("button", { current: true })).toHaveTextContent(/1$/);
    expect(within(screen.getByRole("row", { name: /Art/ })).getByText("-")).toBeInTheDocument();
  });

  it("brings back the saved subjects with Cancel", async () => {
    mockApi({ [ApiPath.GRADES]: [ok(setup())] });
    render(Page);
    await userEvent.click(await screen.findByRole("checkbox", { name: "In Report: Art" }));

    await userEvent.click(screen.getByRole("button", { name: "Cancel Changes" }));

    expect(screen.getByRole("checkbox", { name: "In Report: Art" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Save Subjects" })).toBeDisabled();
  });

  it("saves the subjects ticked with their scale once something changed", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup())], [gradeSubjectsPath(GRADE)]: [ok({})] });
    render(Page);
    await userEvent.click(await screen.findByRole("checkbox", { name: "In Report: Art" }));

    // It asks first, saying how many subjects change and what it does to the reports; No sends nothing.
    ask.mockResolvedValueOnce(false);
    await userEvent.click(screen.getByRole("button", { name: "Save Subjects" }));
    expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Save Subjects?", message: expect.stringMatching(/^1 subject changes in Grade 1\. Reports opened from now on follow this/) }));
    expect((fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([, init]) => init?.method === "PUT")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Save Subjects" }));
    expect(putBody(fetchMock)).toEqual({ subjects: [{ subject_id: ART, scale: "BEGINNER" }] });
  });

  it("shows only the subjects Central lists for the grade, with no tick to add or take one away, and lets the scale be chosen", async () => {
    const fromCentral = { ...setup([{ id: MATH, name: "Mathematics", scale: "EXPLORING" }]), grades: [{ ...setup().grades[0], from_central: true, subjects: [{ id: MATH, name: "Mathematics", scale: "EXPLORING" }] }] };
    mockApi({ [ApiPath.GRADES]: [ok(fromCentral)] });
    render(Page);

    expect(await screen.findByText("Mathematics")).toBeInTheDocument();
    expect(screen.queryByText(/set in Central/)).toBeNull();
    expect(screen.queryByText("Art")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /In Report/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Exploring Scale/ })).toBeInTheDocument();
  });

  it("pages and searches the subjects of a grade with many, and keeps a tick made on the second page", async () => {
    const many = Array.from({ length: 12 }, (_, index) => ({ id: `5b000000-0000-4000-8000-0000000000${String(index + 10)}`, name: `Subject ${String(index + 10)}` }));
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok({ ...setup(), subjects: many })], [gradeSubjectsPath(GRADE)]: [ok({})] });
    render(Page);

    expect(await screen.findByRole("checkbox", { name: "In Report: Subject 10" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "In Report: Subject 21" })).toBeNull();
    await userEvent.click(within(screen.getByRole("navigation", { name: "Pagination" })).getByRole("button", { name: "Next" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "In Report: Subject 21" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Search subjects" }), "Subject 10");
    expect(screen.getAllByRole("checkbox", { name: /In Report/ })).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Save Subjects" }));
    expect(putBody(fetchMock)).toEqual({ subjects: [{ subject_id: many[11]!.id, scale: "BEGINNER" }] });
  });

  it("sets the scale of a subject for every grade of a unit from All Grades, says Varies where the grades differ, and sends only what changed", async () => {
    const GRADE_TWO = "9a000000-0000-4000-8000-000000000002";
    const two = {
      ...setup(),
      grades: [
        { ...setup().grades[0], subjects: [{ id: MATH, name: "Mathematics", scale: "EXPLORING" }, { id: ART, name: "Art", scale: "BEGINNER" }] },
        { id: GRADE_TWO, name: "Grade 2", unit: { id: UNIT, name: "Elementary" }, subjects: [{ id: MATH, name: "Mathematics", scale: "BEGINNER" }] },
      ],
    };
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(two), ok(two)], [unitSubjectScalesPath(UNIT)]: [ok({ updated: 2 })] });
    render(Page);
    const nav = await screen.findByRole("navigation", { name: "Grades" });
    await userEvent.click(within(nav).getByRole("button", { name: /All Grades/ }));

    expect(await screen.findByRole("heading", { name: /Elementary · All Grades/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Scale: Mathematics/ })).toHaveTextContent("Varies");
    expect(screen.getByRole("button", { name: /Scale: Art/ })).toHaveTextContent("Beginner Scale");
    expect(screen.getByRole("button", { name: "Save Scales for Every Grade" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /Scale: Mathematics/ }));
    await userEvent.click(await screen.findByRole("option", { name: /^Beginner Scale/ }));
    await userEvent.click(screen.getByRole("button", { name: "Save Scales for Every Grade" }));

    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: "Save Scales for Every Grade?", message: expect.stringMatching(/^1 subject changes in Elementary\./) }));
    expect(putBody(fetchMock)).toEqual({ subjects: [{ subject_id: MATH, scale: "BEGINNER" }] });
  });

  it("offers no more levels past six, and says why", async () => {
    const six = ["One", "Two", "Three", "Four", "Five", "Six"];
    mockApi({ [ApiPath.GRADES]: [ok({ ...setup(), units: [{ id: UNIT, name: "Elementary", phases: [], chains: [], scales: [{ kind: "MID_SEMESTER", levels: six }] }] })], [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([])] });
    render(LevelsPage);
    expect(await screen.findByRole("textbox", { name: "Level 6" })).toHaveValue("Six");
    expect(screen.getByRole("button", { name: "The most levels a scale has is 6" })).toBeDisabled();
  });

  it("merges a subject into another one after saying which goes into which, and reloads the subjects", async () => {
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(setup()), ok({ subjects: [{ id: MATH, name: "Mathematics" }], grades: setup().grades })], [subjectMergePath(ART)]: [ok({})] });
    render(Page);
    await userEvent.click(await screen.findByRole("button", { name: "Merge Subject: Art" }));
    expect(screen.getByRole("button", { name: "Merge" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /Merge Into/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Mathematics" }));

    expect(screen.getByText(/Art will be merged into Mathematics/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Merge" }));
    const post = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ into_id: MATH });
    // Reloaded with one subject left, which has nothing to be merged into.
    await waitFor(() => expect(screen.queryByRole("checkbox", { name: "In Report: Art" })).toBeNull());
    expect(screen.queryByRole("button", { name: /Merge Subject:/ })).toBeNull();
  });

  it("sets the review phases of the unit: a reviewer in one phase only, a phase needs a reviewer, and it saves only after a change", async () => {
    const fetchMock = mockApi({
      [ApiPath.GRADES]: [ok(setup())],
      [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([{ id: ANA, name: "Ana Reviewer", can_review: true, can_sign_off: false }, { id: BUDI, name: "Budi Principal", can_review: false, can_sign_off: true }])],
      [unitReviewChainPath(UNIT)]: [ok({})],
    });
    render(PhasesPage);
    // Nothing set yet: an empty review and sign-off, and nothing to save.
    expect(await screen.findByRole("button", { name: "Add Phase" })).toBeInTheDocument();
    expect(screen.getByText("Editor Review")).toBeInTheDocument();
    expect(screen.getByText("Principal Sign-off")).toBeInTheDocument();
    expect(screen.getByText(/The report goes to families after the sign-off/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Phases" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Add Phase" }));
    // Each phase is named by its place: a review added comes before the sign-off, which stays last and cannot be moved or removed.
    for (const action of ["Move Phase Up", "Move Phase Down", "Remove Phase"]) expect(screen.getByRole("button", { name: `${action}: Principal Sign-off` })).toBeDisabled();
    expect(screen.getByText("Review 1")).toBeInTheDocument();
    expect(screen.getByText("Review 2")).toBeInTheDocument();
    // A phase without a reviewer cannot be saved.
    expect(screen.getByRole("button", { name: "Save Phases" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /Reviewers: Review 1/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Ana Reviewer" }));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: /Reviewers: Review 2/ }));
    // The people of the first phase are not offered again.
    expect(screen.queryByRole("option", { name: "Ana Reviewer" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Remove Phase: Review 2" }));
    expect(screen.queryByText("Review 2")).toBeNull();
    expect(screen.getByText("Editor Review")).toBeInTheDocument();
    // No sign-off yet: it says so, and Save waits.
    expect(screen.getByText("Choose who signs off before saving")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Phases" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Reviewers: Principal Sign-off/ }));
    expect(screen.queryByRole("option", { name: "Ana Reviewer" })).toBeNull();
    await userEvent.click(await screen.findByRole("option", { name: "Budi Principal" }));
    await userEvent.keyboard("{Escape}");

    await userEvent.click(screen.getByRole("button", { name: "Save Phases" }));
    // It says where the reports under review go on from.
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: "Save Review Phases?", message: expect.stringMatching(/^Monthly reports of Elementary are reviewed in 2 phases\. Reports under review now go on from the first phase that changed/) }));
    await waitFor(() => expect(putBody(fetchMock)).toEqual({ kind: "CLASS_REPORT", phases: [{ reviewer_ids: [ANA] }, { reviewer_ids: [BUDI] }] }));
  });

  it("sets the phases for each type of report on its own, and keeps the type fixed while something is unsaved", async () => {
    const withIep = { ...setup(), units: [{ id: UNIT, name: "Elementary", phases: [], chains: [{ kind: "IEP_MONTHLY", phases: [{ position: 0, reviewers: [{ id: BUDI, name: "Budi Reviewer" }] }] }] }] };
    const fetchMock = mockApi({
      [ApiPath.GRADES]: [ok(withIep)],
      [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([{ id: ANA, name: "Ana Reviewer" }])],
      [unitReviewCandidatesPath(UNIT, "IEP_MONTHLY")]: [ok([{ id: ANA, name: "Ana Reviewer", can_review: false, can_sign_off: true }, { id: BUDI, name: "Budi Reviewer", can_review: true, can_sign_off: false }])],
      [unitReviewChainPath(UNIT)]: [ok({})],
    });
    render(PhasesPage);
    await screen.findByRole("button", { name: "Add Phase" });
    expect(screen.queryByPlaceholderText("Phase 1")).toBeNull();
    // The IEP is its own group, of the whole unit only.
    expect(screen.getByRole("button", { name: /^For/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "IEP" }));
    expect(screen.getByRole("button", { name: /^Report\b/ })).toHaveTextContent("Plan IEP");
    await userEvent.click(screen.getByRole("button", { name: /^Report\b/ }));
    await userEvent.click(await screen.findByRole("option", { name: "IEP Monthly" }));
    expect(screen.queryByRole("button", { name: /^For/ })).toBeNull();
    // The saved review of that type is shown with the sign-off still to set, and nothing is saved yet.
    expect(await screen.findByText("Editor Review")).toBeInTheDocument();
    expect(screen.getByText("Principal Sign-off")).toBeInTheDocument();
    // An IEP chain is one for every period.
    expect(screen.queryByRole("button", { name: /^Effective From/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Save Phases" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Reviewers: Principal Sign-off/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Ana Reviewer" }));
    await userEvent.keyboard("{Escape}");
    // With something unsaved neither the report nor the group can be changed.
    expect(screen.getByRole("button", { name: /^Report\b/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "General" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Save Phases" }));
    await waitFor(() => expect(putBody(fetchMock)).toEqual({ kind: "IEP_MONTHLY", phases: [{ reviewer_ids: [BUDI] }, { reviewer_ids: [ANA] }] }));
  });

  it("gives the IEP Weekly one row of reviewers, with no phase to add, move or remove", async () => {
    const fetchMock = mockApi({
      [ApiPath.GRADES]: [ok(setup())],
      [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([])],
      [unitReviewCandidatesPath(UNIT, "IEP_WEEKLY")]: [ok([{ id: ANA, name: "Ana Reviewer", can_review: true, can_sign_off: false }, { id: BUDI, name: "Budi Principal", can_review: false, can_sign_off: true }])],
      [unitReviewChainPath(UNIT)]: [ok({})],
    });
    render(PhasesPage);
    await userEvent.click(await screen.findByRole("radio", { name: "IEP" }));
    await userEvent.click(screen.getByRole("button", { name: /^Report\b/ }));
    await userEvent.click(await screen.findByRole("option", { name: "IEP Weekly" }));

    expect(screen.getByText(/One of the reviewers is enough to approve a week/)).toBeInTheDocument();
    expect(screen.getByText(/the IEP coordinators of the unit review the weeks/)).toBeInTheDocument();
    expect(screen.queryByText("Principal Sign-off")).toBeNull();
    expect(screen.queryByRole("button", { name: /Add Phase|Move Phase|Remove Phase/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Reviewers: Reviewer/ }));
    expect(await screen.findByRole("option", { name: "Ana Reviewer" })).toBeInTheDocument();
    // Whoever only signs off cannot review a week.
    expect(screen.queryByRole("option", { name: "Budi Principal" })).toBeNull();
    await userEvent.click(screen.getByRole("option", { name: "Ana Reviewer" }));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Save Phases" }));
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/^IEP Weekly of Elementary is reviewed by the reviewers you picked\. One of them is enough/) }));
    await waitFor(() => expect(putBody(fetchMock)).toEqual({ kind: "IEP_WEEKLY", phases: [{ reviewer_ids: [ANA] }] }));
  });

  it("starts the phases of a class report from a period: a period without its own follows the earlier ones, Save sends it, and its own can be removed after asking", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-17T03:00:00Z"));
    const HEAD = "2a000000-0000-4000-8000-000000000003";
    const phase = (id: string, name: string) => [{ position: 0, name: null, reviewers: [{ id, name }] }, { position: 1, name: null, reviewers: [{ id: HEAD, name: "Head Principal" }] }];
    const versioned = {
      ...setup(),
      units: [{ id: UNIT, name: "Elementary", phases: phase(ANA, "Ana Reviewer"), chains: [{ kind: "CLASS_REPORT", phases: phase(ANA, "Ana Reviewer"), versions: [{ effective_from: null, phases: phase(ANA, "Ana Reviewer") }, { effective_from: "2027-01", phases: phase(BUDI, "Budi Reviewer") }] }] }],
    };
    const year = { id: "3a000000-0000-4000-8000-000000000001", name: "2026/2027", start_date: "2026-07-01", end_date: "2027-06-30", is_active: true, semesters: [
      { id: "3b000000-0000-4000-8000-000000000001", name: "Semester 1", position: 1, start_date: "2026-07-13", end_date: "2026-12-18", half_end_date: null },
      { id: "3b000000-0000-4000-8000-000000000002", name: "Semester 2", position: 2, start_date: "2027-01-04", end_date: "2027-06-25", half_end_date: null },
    ] };
    const fetchMock = mockApi({
      [ApiPath.GRADES]: [ok(versioned)],
      [ApiPath.ACADEMIC_YEARS]: [ok([year])],
      [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([{ id: ANA, name: "Ana Reviewer", can_review: true, can_sign_off: false }, { id: BUDI, name: "Budi Reviewer", can_review: true, can_sign_off: false }, { id: HEAD, name: "Head Principal", can_review: false, can_sign_off: true }])],
      [unitReviewChainPath(UNIT)]: [ok({})],
    });
    const puts = () => (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "PUT").map(([, init]) => JSON.parse(String(init!.body)));
    try {
      render(PhasesPage);
      await screen.findByRole("button", { name: "Add Phase" });
      // The months of the school year, the one with its own phases marked.
      await userEvent.click(screen.getByRole("button", { name: /^Effective From/ }));
      expect(await screen.findByRole("option", { name: "From the Start · Set" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "January 2027 · Set" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "June 2027" })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("option", { name: "November 2026" }));
      // November has none of its own: it follows those from the start, and has nothing to remove.
      expect(screen.getByRole("note")).toHaveTextContent("Follows the phases from the start. Saving starts new phases from November 2026.");
      expect(screen.queryByRole("button", { name: "Remove These Phases" })).toBeNull();
      expect(screen.getByRole("button", { name: "Save Phases" })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: /Reviewers: Editor Review/ }));
      await userEvent.click(await screen.findByRole("option", { name: "Budi Reviewer" }));
      await userEvent.keyboard("{Escape}");
      // The period stays while something is unsaved.
      expect(screen.getByRole("button", { name: /^Effective From/ })).toBeDisabled();
      await userEvent.click(screen.getByRole("button", { name: "Save Phases" }));
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/^From November 2026, .* Earlier periods keep their phases\.$/) }));
      await waitFor(() => expect(puts()[0]).toEqual({ kind: "CLASS_REPORT", effective_from: "2026-11", phases: [{ reviewer_ids: [ANA, BUDI] }, { reviewer_ids: [HEAD] }] }));

      // January has its own: removing it asks first, saying where its months go back to.
      await waitFor(() => expect(screen.getByRole("button", { name: /^Effective From/ })).toBeEnabled());
      await userEvent.click(screen.getByRole("button", { name: /^Effective From/ }));
      await userEvent.click(await screen.findByRole("option", { name: "January 2027 · Set" }));
      expect(screen.queryByRole("note")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Remove These Phases" }));
      expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: "Remove These Phases?", message: "January 2027 and later go back to the phases from the start." }));
      await waitFor(() => expect(puts()[1]).toEqual({ kind: "CLASS_REPORT", effective_from: "2027-01", phases: [] }));

      // A Mid Semester chain starts at a semester.
      await waitFor(() => expect(screen.getByRole("button", { name: /^Report\b/ })).toBeEnabled());
      await userEvent.click(screen.getByRole("button", { name: /^Report\b/ }));
      await userEvent.click(await screen.findByRole("option", { name: "Mid Semester" }));
      await userEvent.click(screen.getByRole("button", { name: /^Effective From/ }));
      expect(await screen.findByRole("option", { name: "Semester 2, 2026/2027" })).toBeInTheDocument();
      expect(screen.queryByRole("option", { name: "November 2026" })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("names three or four levels of the unit for each report type, each named and each its own, and saves only after a change", async () => {
    const fetchMock = mockApi({
      [ApiPath.GRADES]: [ok(setup())],
      [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([])],
      [unitReportScalePath(UNIT)]: [ok({ kind: "MID_SEMESTER", levels: ["Exploring", "Emerging", "Thriving", "Bridging Over"] })],
    });
    render(LevelsPage);
    // A unit with none of its own starts with the default three.
    expect(await screen.findByRole("textbox", { name: "Level 3" })).toHaveValue("Thriving");
    expect(screen.getByRole("button", { name: "Save Levels" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove Level: 1" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Add Level" }));
    // Up to six levels.
    expect(screen.getByRole("button", { name: "Add Level" })).toBeEnabled();
    // A level without a name, or with the name of another, cannot be saved.
    expect(screen.getByText("Name this level")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Levels" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Level 4" }), "thriving");
    expect(screen.getAllByText("Each level needs its own name")).toHaveLength(2);
    await userEvent.clear(screen.getByRole("textbox", { name: "Level 4" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Level 4" }), "Bridging Over");
    // No count under the name: the rows stay even; the limit is still kept.
    expect(screen.queryByText("13/40")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Level 4" })).toHaveAttribute("maxlength", "40");
    // The report type stays while something is unsaved.
    expect(screen.getByRole("button", { name: /Report Type of the Levels/ })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Save Levels" }));
    // What it does to approved narratives is said in the question, not on the card.
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: "Save Levels?", message: expect.stringMatching(/Added Bridging Over\..*An approved narrative keeps the levels it was approved with/) }));
    await waitFor(() => expect(putBody(fetchMock)).toEqual({ kind: "MID_SEMESTER", levels: ["Exploring", "Emerging", "Thriving", "Bridging Over"] }));
  });

  it("shows what each scale holds where a subject is put on it, and names the levels of each subject scale of the unit", async () => {
    const own = { ...setup([{ id: MATH, name: "Mathematics", scale: "BEGINNER" }]), units: [{ id: UNIT, name: "Elementary", phases: [], chains: [], subject_scales: [{ scale: "BEGINNER", levels: ["Starting", "Beginner", "Developing", "Achieved"] }] }] };
    const fetchMock = mockApi({ [ApiPath.GRADES]: [ok(own), ok(own), ok(own)], [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([])], [unitScaleLevelsPath(UNIT)]: [ok({ scale: "BEGINNER", levels: ["Starting", "Beginner", "Growing", "Achieved", "Mastered"] })] });
    const { unmount } = render(Page);
    // The button names the scale only; the list shows how many levels it has, and a scale the unit has not named has the default three.
    const scale = await screen.findByRole("button", { name: /Scale: Mathematics/ });
    expect(scale).toHaveTextContent(/^Beginner Scale$/);
    await userEvent.click(scale);
    expect(await screen.findByRole("option", { name: "Beginner Scale: 4 levels" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Exploring Scale: 3 levels" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    unmount();

    // The levels of each subject scale are named in Levels.
    render(LevelsPage);
    expect(await screen.findByRole("textbox", { name: "Beginner Scale: Level 4" })).toHaveValue("Achieved");
    expect(screen.getByRole("button", { name: "Save Subject Scale" })).toBeDisabled();
    await userEvent.clear(screen.getByRole("textbox", { name: "Beginner Scale: Level 3" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Beginner Scale: Level 3" }), "Growing");
    await userEvent.click(screen.getByRole("button", { name: "Add Scale Level" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Beginner Scale: Level 5" }), "Mastered");
    // The scale stays while something is unsaved.
    expect(screen.getByRole("button", { name: /Subject Scale of the Levels/ })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Save Subject Scale" }));
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: "Save Subject Scale?", message: expect.stringMatching(/^Renamed Developing to Growing\. Added Mastered\. Changes apply to reports still being written/) }));
    await waitFor(() => expect(putBody(fetchMock)).toEqual({ scale: "BEGINNER", levels: ["Starting", "Beginner", "Growing", "Achieved", "Mastered"] }));
  });

  it("lists the units on the unit pages, opens the first, and shows the phases of the unit picked", async () => {
    const SMP = "1a000000-0000-4000-8000-000000000002";
    const lone = [{ position: 0, reviewers: [{ id: BUDI, name: "Budi Reviewer" }] }, { position: 1, reviewers: [] }];
    const two = {
      ...setup(),
      units: [
        { id: UNIT, name: "Elementary", phases: [], chains: [] },
        { id: SMP, name: "Junior High", phases: [], chains: [{ kind: "CLASS_REPORT", phases: lone, versions: [{ effective_from: null, phases: lone }], missing: "NO_SIGN_OFF", waiting: [{ month: "2026-10", count: 2 }] }] },
      ],
    };
    mockApi({ [ApiPath.GRADES]: [ok(two)], [unitReviewCandidatesPath(UNIT, "CLASS_REPORT")]: [ok([])], [unitReviewCandidatesPath(SMP, "CLASS_REPORT")]: [ok([{ id: BUDI, name: "Budi Reviewer" }])] });
    render(PhasesPage);
    const units = await screen.findByRole("navigation", { name: "Units" });
    // Units only; no grade to pick here.
    expect(within(units).getByRole("button", { name: /Elementary/ })).toHaveAttribute("aria-current", "true");
    expect(within(units).queryByRole("button", { name: /Grade 1/ })).toBeNull();
    expect(screen.getByRole("heading", { name: /Review Phases · Elementary/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reviewers: Editor Review/ })).toHaveTextContent("Pick Reviewers");
    // The unit whose sign-off is missing is marked, the other one is not, and what waits is said.
    expect(within(units).getByRole("button", { name: /Junior High/ })).toHaveTextContent("Not Complete");
    expect(within(units).getByRole("button", { name: /Elementary/ })).not.toHaveTextContent("Not Complete");
    expect(screen.queryByRole("status")).toBeNull();

    await userEvent.click(within(units).getByRole("button", { name: /Junior High/ }));
    expect(await screen.findByRole("heading", { name: /Review Phases · Junior High/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reviewers: Editor Review/ })).toHaveTextContent("Budi Reviewer");
    expect(screen.getByRole("status")).toHaveTextContent("2 reports reviewed and waiting for a sign-off (October 2026)");
    expect(screen.getByText("Choose who signs off before saving")).toBeInTheDocument();
  });
});
