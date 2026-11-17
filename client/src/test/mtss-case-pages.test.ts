import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MTSS_CASES_PATH, mtssCaseLeadPath, mtssCasePath, mtssCaseTeamPath, mtssPeoplePath, mtssStudentsPath } from "#lib/constants/api.ts";
import { MtssSafetyText, MtssText, MtssWizardText } from "#lib/constants/copy.ts";
import { MtssCaseStep, MtssArea, MtssTeamRole } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route, mtssCaseRoute } from "#lib/constants/routes.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { CASE_ID, LEAD, STUDENT_ID, mtssCase, paging } from "./mtss-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));
vi.mock("$app/state", () => ({ page: { params: { id: "7c000000-0000-4000-8000-000000000001" }, url: new URL("http://localhost/mtss") } }));

const { default: NewCasePage } = await import("../routes/(app)/mtss/cases/new/+page.svelte");
const { MtssCaseState } = await import("#lib/stores/mtss-case.svelte.ts");
const { default: CasePage } = await import("../routes/(app)/mtss/cases/[id]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { MtssCaseFormState } = await import("#lib/stores/mtss-case-form.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

const students = mtssStudentsPath({ size: "25" });
const person = (id: string, name: string) => ({ person_id: id, name, email: `${id}@millennia21.id` });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);
// The searches that were asked for, in the order they were made (the first, empty one is left out).
const searches = (fetch: ReturnType<typeof vi.fn>) =>
  (fetch.mock.calls as unknown as [unknown][])
    .map(([url]) => new URL(String(url), "http://x").searchParams.get("search"))
    .filter((value): value is string => value !== null && value !== "");
const bodyOf = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String(calls(fetch, method)[0]![1]!.body));

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockReset();
  vi.unstubAllGlobals();
});

describe("the form that opens a case, in four steps", () => {
  const studentList = ok({ items: [{ id: STUDENT_ID, nis: "2401", full_name: "Ana Putri", class: { id: "c1000000-0000-4000-8000-000000000001", name: "Class 3A" }, open_cases: [] }], paging: paging(1) });
  const open = (permissions: string[], routes: Parameters<typeof mockApi>[0] = {}) => {
    const fetch = mockApi({ [students]: [studentList], ...routes });
    session.user = validMe({ permissions });
    render(NewCasePage);
    return fetch;
  };
  const next = () => userEvent.click(screen.getByRole("button", { name: MtssWizardText.NEXT }));
  const chooseStudent = async () => {
    await userEvent.click(await screen.findByRole("button", { name: /Ana Putri/ }));
  };
  const fillConcern = async () => {
    await userEvent.click(screen.getByRole("button", { name: new RegExp(MtssText.AREAS_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Literacy" }));
    await userEvent.type(screen.getByLabelText(MtssText.CONCERN_LABEL), "Reads below the class");
    await userEvent.type(screen.getByLabelText(MtssText.STRENGTHS_LABEL), "Curious");
  };
  const toSafety = async () => {
    await chooseStudent();
    await next();
    await fillConcern();
    await next();
  };
  const toReview = async () => {
    await toSafety();
    await next();
  };
  const step = () => screen.getByRole("heading", { level: 2 });

  it("starts on the student, with Next off until one is chosen", async () => {
    open(WRITER);
    const button = await screen.findByRole("button", { name: MtssWizardText.NEXT });
    expect(button).toBeDisabled();
    expect(step()).toHaveTextContent("Step 1 of 4: Student");
    expect(within(screen.getByRole("navigation", { name: MtssWizardText.STEPS_LABEL })).getByRole("button", { name: MtssWizardText.STEP_STUDENT })).toHaveAttribute("aria-current", "step");
    expect(screen.queryByRole("button", { name: MtssWizardText.BACK })).not.toBeInTheDocument();

    await chooseStudent();

    expect(screen.getByRole("group", { name: MtssWizardText.CHOSEN })).toHaveTextContent("Ana Putri");
    expect(button).toBeEnabled();
  });

  it("changes the student after one was picked", async () => {
    open(WRITER);
    await chooseStudent();

    await userEvent.click(screen.getByRole("button", { name: MtssWizardText.CHANGE_STUDENT }));

    expect(await screen.findByRole("button", { name: /Ana Putri/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MtssWizardText.NEXT })).toBeDisabled();
  });

  it("searches the students when the typing pauses, once for what was typed", async () => {
    const fetch = open(WRITER, { [mtssStudentsPath({ search: "ana", size: "25" })]: [studentList] });
    await userEvent.type(await screen.findByPlaceholderText(MtssWizardText.SEARCH_PLACEHOLDER), "ana");

    await vi.waitFor(() => expect(searches(fetch)).toEqual(["ana"]));
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(searches(fetch)).toEqual(["ana"]);
  });

  it("keeps Next off in the concern step until the areas, the concern and the strengths are given, and keeps them on Back", async () => {
    open(WRITER);
    await chooseStudent();
    await next();
    expect(step()).toHaveTextContent("Step 2 of 4: Concern");
    const button = screen.getByRole("button", { name: MtssWizardText.NEXT });
    expect(button).toBeDisabled();

    await fillConcern();
    expect(button).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: MtssWizardText.BACK }));
    expect(step()).toHaveTextContent("Step 1 of 4: Student");
    await next();

    expect(screen.getByLabelText(MtssText.CONCERN_LABEL)).toHaveValue("Reads below the class");
    expect(screen.getByRole("button", { name: MtssWizardText.NEXT })).toBeEnabled();
  });

  it("says what the safety screen means as soon as a fact is ticked, and does not let a stopped case go on", async () => {
    open(WRITER);
    await toSafety();
    expect(step()).toHaveTextContent("Step 3 of 4: Safety");
    const status = () => screen.getByRole("status");
    expect(status()).toHaveTextContent(MtssText.OUTCOME_CLEAR);

    await userEvent.click(screen.getByLabelText(MtssSafetyText.DEVELOPMENTAL_NEED));
    expect(status()).toHaveTextContent(MtssText.OUTCOME_PARALLEL);
    expect(screen.getByLabelText(new RegExp(MtssText.PATHWAY_LABEL))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MtssWizardText.NEXT })).toBeEnabled();

    await userEvent.click(screen.getByLabelText(MtssSafetyText.IMMEDIATE_DANGER));
    expect(status()).toHaveTextContent(MtssText.OUTCOME_STOP);
    expect(screen.getByRole("button", { name: MtssWizardText.NEXT })).toBeDisabled();
  });

  it("shows what was written in the review, and takes the person back to a step to change it", async () => {
    open(WRITER);
    await toReview();
    expect(step()).toHaveTextContent("Step 4 of 4: Review");
    expect(screen.getByText("Ana Putri")).toBeInTheDocument();
    expect(screen.getByText("Reads below the class")).toBeInTheDocument();
    expect(screen.getByText("Literacy")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: MtssText.SAVE_CASE })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: `${MtssWizardText.EDIT}: ${MtssWizardText.STEP_CONCERN}` }));

    expect(step()).toHaveTextContent("Step 2 of 4: Concern");
    expect(screen.getByLabelText(MtssText.CONCERN_LABEL)).toHaveValue("Reads below the class");
    expect(screen.getByRole("button", { name: MtssWizardText.STEP_REVIEW })).toBeEnabled();
  });

  it("does not open a step ahead before the ones behind it are right", async () => {
    open(WRITER);
    await chooseStudent();
    await next();

    expect(screen.getByRole("button", { name: MtssWizardText.STEP_SAFETY })).toBeDisabled();
    expect(screen.getByRole("button", { name: MtssWizardText.STEP_REVIEW })).toBeDisabled();
    await fillConcern();
    expect(screen.getByRole("button", { name: MtssWizardText.STEP_SAFETY })).toBeEnabled();
  });

  it("opens the case with the intake and the safety facts, then goes to it", async () => {
    const opened = mtssCase();
    const fetch = open(WRITER, { [MTSS_CASES_PATH]: [{ status: 201, body: { data: opened } }] });
    await chooseStudent();
    await next();
    await fillConcern();
    await userEvent.type(screen.getByLabelText(MtssText.VOICE_LABEL), "I like stories");
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: MtssText.SAVE_CASE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(bodyOf(fetch, "POST")).toEqual({
      student_id: STUDENT_ID,
      areas: [MtssArea.LITERACY],
      concern: "Reads below the class",
      strengths: "Curious",
      student_voice: "I like stories",
      family_input: null,
      safety: { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false, pathway_reference: null },
    });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(mtssCaseRoute(CASE_ID)));
  });

  it("sends the reference of the formal pathway when there is one", async () => {
    const fetch = open(WRITER, { [MTSS_CASES_PATH]: [{ status: 201, body: { data: mtssCase() } }] });
    await toSafety();
    await userEvent.click(screen.getByLabelText(MtssSafetyText.FORMAL_REQUEST));
    await userEvent.type(screen.getByLabelText(new RegExp(MtssText.PATHWAY_LABEL)), "SE-2026-14");
    await next();
    await userEvent.click(screen.getByRole("button", { name: MtssText.SAVE_CASE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(bodyOf(fetch, "POST").safety).toMatchObject({ formal_request: true, pathway_reference: "SE-2026-14" });
  });

  it("shows the reason of the server in the review when the area is already open", async () => {
    open(WRITER, { [MTSS_CASES_PATH]: [{ status: 409, body: { errors: "This student already has an open case for this area" } }] });
    await toReview();
    await userEvent.click(screen.getByRole("button", { name: MtssText.SAVE_CASE }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This student already has an open case for this area");
    expect(goto).not.toHaveBeenCalledWith(mtssCaseRoute(CASE_ID));
  });

  it("sends a reader back to the list and asks for nothing", () => {
    const fetch = open(READER);

    expect(goto).toHaveBeenCalledWith(Route.MTSS, { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("one case", () => {
  const open = (permissions: string[], item = mtssCase(), routes: Parameters<typeof mockApi>[0] = {}) => {
    const fetch = mockApi({ [mtssCasePath(CASE_ID)]: [ok(item)], ...routes });
    session.user = validMe({ permissions });
    render(CasePage);
    return fetch;
  };

  it("shows what was written at intake, the team and the safety screen", async () => {
    open(READER, mtssCase({ student_voice: "I like stories", team: [{ ...LEAD, role: MtssTeamRole.LEAD }, { person_id: "p2", name: "Second Teacher", role: MtssTeamRole.MEMBER }] }));

    expect(await screen.findByText("Ana Putri")).toBeInTheDocument();
    expect(screen.getByText("Reads well below the class")).toBeInTheDocument();
    expect(screen.getByText("Curious and kind")).toBeInTheDocument();
    expect(screen.getByText("I like stories")).toBeInTheDocument();
    expect(screen.getByText("Second Teacher")).toBeInTheDocument();
    expect(screen.getByText("Clear For MTSS")).toBeInTheDocument();
  });

  it("offers Edit Case, Change Lead and Edit Team only to those who may", async () => {
    open(READER, mtssCase({ can_edit: false, can_manage: false, can_team: false }));
    await screen.findByText("Ana Putri");
    for (const name of [MtssText.EDIT_CASE, MtssText.CHANGE_LEAD, MtssText.EDIT_TEAM]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
  });

  it("changes the intake with the version it was read at", async () => {
    const saved = mtssCase({ concern: "Changed", version: 2 });
    const fetch = open(WRITER, mtssCase(), { [mtssCasePath(CASE_ID)]: [ok(mtssCase()), ok(saved)] });
    await userEvent.click(await screen.findByRole("button", { name: MtssText.EDIT_CASE }));
    const dialog = await screen.findByRole("dialog", { name: MtssText.EDIT_CASE_TITLE });
    const save = within(dialog).getByRole("button", { name: MtssText.EDIT_CASE });
    expect(save).toBeDisabled();

    await userEvent.clear(within(dialog).getByLabelText(MtssText.CONCERN_LABEL));
    await userEvent.type(within(dialog).getByLabelText(MtssText.CONCERN_LABEL), "Changed");
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(fetch, "PUT")).toMatchObject({ concern: "Changed", areas: [MtssArea.LITERACY], expected_version: 1 });
    expect(toast.items.map((item) => item.message)).toContain(MtssText.CASE_SAVED);
  });

  it("gives the case to another lead chosen from the people who may lead", async () => {
    const people = mtssPeoplePath({ role: "LEAD", size: "25" });
    const fetch = open(MANAGER, mtssCase({ can_manage: true }), { [people]: [ok({ items: [person("p-new", "New Lead")], paging: paging(1) })], [mtssCaseLeadPath(CASE_ID)]: [ok(mtssCase({ version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: MtssText.CHANGE_LEAD }));
    const dialog = await screen.findByRole("dialog", { name: MtssText.CHANGE_LEAD_TITLE });
    const save = within(dialog).getByRole("button", { name: MtssText.CHANGE_LEAD });
    expect(save).toBeDisabled();

    await userEvent.click(await within(dialog).findByRole("button", { name: /^New Lead p-new/ }));
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(fetch, "PUT")).toEqual({ lead_person_id: "p-new", expected_version: 1 });
  });

  it("sets the team by adding and removing members, and never lists the lead", async () => {
    const people = mtssPeoplePath({ role: "MEMBER", size: "25" });
    const fetch = open(WRITER, mtssCase({ team: [{ ...LEAD, role: MtssTeamRole.LEAD }, { person_id: "p2", name: "Second Teacher", role: MtssTeamRole.MEMBER }] }), {
      [people]: [ok({ items: [person("p-lead", "Lead Teacher"), person("p2", "Second Teacher"), person("p3", "Third Teacher")], paging: paging(3) })],
      [mtssCaseTeamPath(CASE_ID)]: [ok(mtssCase({ version: 2 }))],
    });
    await userEvent.click(await screen.findByRole("button", { name: MtssText.EDIT_TEAM }));
    const dialog = await screen.findByRole("dialog", { name: MtssText.EDIT_TEAM_TITLE });
    const save = within(dialog).getByRole("button", { name: MtssText.EDIT_TEAM });
    expect(save).toBeDisabled();
    expect(within(dialog).queryByRole("button", { name: /Lead Teacher/ })).not.toBeInTheDocument();

    await userEvent.click(await within(dialog).findByRole("button", { name: /Third Teacher/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: `${MtssText.TEAM_REMOVE}: Second Teacher` }));
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(fetch, "PUT")).toEqual({ members: ["p3"], expected_version: 1 });
  });

  it("says there is no access when the case is out of reach", async () => {
    mockApi({ [mtssCasePath(CASE_ID)]: [{ status: 403 }] });
    session.user = validMe({ permissions: READER });
    render(CasePage);

    expect(await screen.findByText(/access/i)).toBeInTheDocument();
  });

  it("keeps the lead and a member twice out of the team, and stops at eight", async () => {
    mockApi({ [mtssCasePath(CASE_ID)]: [ok(mtssCase({ version: 3 }))] });
    const state = new MtssCaseState();
    await state.load(CASE_ID);
    state.openTeam();

    state.addMember(person("p-lead", "Lead Teacher"));
    state.addMember(person("p2", "Second Teacher"));
    state.addMember(person("p2", "Second Teacher"));
    expect(state.team.map((member) => member.person_id)).toEqual(["p2"]);

    for (let index = 0; index < 10; index += 1) state.addMember(person(`x${index}`, `Member ${index}`));
    expect(state.team).toHaveLength(8);
    expect(state.canSaveTeam).toBe(true);
  });
});

describe("the state of the form that opens a case", () => {
  const student = { id: "s1", nis: "1", full_name: "Ana", class: null, open_cases: [] };
  const filled = () => {
    const intake = new MtssCaseFormState();
    intake.chooseStudent(student);
    intake.setAreas([MtssArea.LITERACY]);
    intake.set("concern", "c");
    intake.set("strengths", "s");
    return intake;
  };

  it("does not jump to a step ahead of the one it is at while a step before it is wrong", () => {
    const intake = new MtssCaseFormState();

    intake.goTo(MtssCaseStep.REVIEW);

    expect(intake.step).toBe(MtssCaseStep.STUDENT);
  });

  it("jumps ahead when everything before the step is right", () => {
    const intake = filled();

    intake.goTo(MtssCaseStep.REVIEW);

    expect(intake.step).toBe(MtssCaseStep.REVIEW);
  });

  it("opens the case only from the review", () => {
    const intake = filled();

    expect(intake.canSubmit).toBe(false);
    intake.goTo(MtssCaseStep.REVIEW);
    expect(intake.canSubmit).toBe(true);
  });
});
