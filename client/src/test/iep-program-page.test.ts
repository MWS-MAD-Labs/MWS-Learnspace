import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramCommandPath, iepProgramPath, iepProgramSectionPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { IepNoteText, IepPrintText, IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { IepAdaptation, IepProgramCommand, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import type { IepProgramContent } from "#lib/validation/iep-program.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { CATALOG, PROGRAM_ID, REQUIRED, completeContent, emptyContent, iepProgram, programList, startedContent } from "./iep-program-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ProgramPage } = await import("../routes/(app)/iep/students/[id]/plan-iep/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const LIST = iepStudentProgramsPath(IEP_STUDENT_ID);
const CATALOG_PATH = iepCatalogPath();
const PROGRAM = iepProgramPath(PROGRAM_ID);
const SECOND = { id: "5d2c0000-0000-4000-8000-0000000000f2", name: "Semester 2", start_date: "2026-12-31", end_date: "2027-06-30" };
const CLASS_ID = "5d2c0000-0000-4000-8000-000000000010";

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));
const TITLE: Record<IepProgramSection, string> = {
  [IepProgramSection.IDENTITY]: "Student Identity",
  [IepProgramSection.TEAM]: "IEP Team",
  [IepProgramSection.PERFORMANCE]: "Performance Areas",
  [IepProgramSection.SERVICES]: "Services, Modifications and Accommodations",
  [IepProgramSection.GOALS]: "Annual Goals",
  [IepProgramSection.SCHEDULE]: "Service Schedule",
  [IepProgramSection.MEASURES]: "Measuring Progress",
  [IepProgramSection.HOME]: "Partnership and Support at Home",
  [IepProgramSection.CONSENT]: "Parent Consent",
};
const section = (key: IepProgramSection) => screen.getByRole("region", { name: new RegExp(TITLE[key]) });

const services = () => screen.getByRole("region", { name: /Services, Modifications and Accommodations/ });

// One section is shown at a time: Next goes on to the one asked for.
const show = async (key: IepProgramSection) => {
  for (let step = 0; step < 9 && !screen.queryByRole("region", { name: new RegExp(TITLE[key]) }); step++) await userEvent.click(screen.getByRole("button", { name: IepProgramText.NEXT }));
  return section(key);
};
const menu = async (key: IepProgramSection) => {
  await show(key);
  await userEvent.click(within(section(key)).getByRole("button", { name: `${TITLE[key]} ${IepProgramText.SECTION_ACTIONS}` }));
};
const edit = async (key: IepProgramSection) => {
  await show(key);
  await userEvent.click(within(section(key)).getByRole("button", { name: IepProgramText.EDIT }));
};

afterEach(() => {
  session.user = null;
  toast.clear();
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => as(WRITER));

describe("/iep/students/[id]/plan-iep", () => {
  it("offers the SE teacher to start the IEP when there is none, and tells a reader it was not started", async () => {
    mockApi({ [LIST]: [ok(programList({ items: [], startable: [SECOND], can_create: true }))], [CATALOG_PATH]: [ok({ items: CATALOG })] });
    render(ProgramPage);
    expect(await screen.findByRole("button", { name: "Start Semester 2" })).toBeInTheDocument();
    cleanup();

    as([Permission.USE, Permission.IEP_READ]);
    mockApi({ [LIST]: [ok(programList({ items: [], startable: [SECOND], can_create: false }))], [CATALOG_PATH]: [ok({ items: CATALOG })] });
    render(ProgramPage);
    expect(await screen.findByText(IepProgramText.EMPTY_READER)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Start Semester 2" })).toBeNull();
  });

  it("shows one section at a time, numbered from one to nine, with Previous and Next and where it stands, and the status and the semester", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);

    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.getByText("1 of 9 · Student Identity")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepProgramText.PREVIOUS })).toBeDisabled();
    const seen: string[] = [];
    for (let step = 0; step < 9; step++) {
      seen.push(screen.getByRole("heading", { level: 2 }).textContent!.replace(/\s+/g, " ").trim().slice(0, 1));
      if (step < 8) await userEvent.click(screen.getByRole("button", { name: IepProgramText.NEXT }));
    }
    expect(seen).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(screen.getByRole("button", { name: IepProgramText.NEXT })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.PREVIOUS }));
    expect(screen.getByText("8 of 9 · Partnership and Support at Home")).toBeInTheDocument();
    expect(screen.getAllByText("Draft").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Semester 1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2026-07-01 to 2026-12-19").length).toBeGreaterThan(0);
    expect(screen.getByText("0 of 7 Required Sections Done")).toBeInTheDocument();
  });

  it("opens the list of all sections from the foot, with the Done ones marked, and goes to the one picked", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ done_sections: ["IDENTITY"] as never }))] });
    render(ProgramPage);

    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.GO_TO_SECTION }));
    const items = screen.getAllByRole("menuitem");
    expect(items).toHaveLength(9);
    expect(items[0]).toHaveAttribute("aria-current", "true");
    expect(screen.getAllByRole("img", { name: IepProgramText.DONE_BADGE })).toHaveLength(1);
    expect(items[0]).toContainElement(screen.getByRole("img", { name: IepProgramText.DONE_BADGE }));
    await userEvent.click(items[4]!);
    expect(screen.getByText(/^5 of 9 · /)).toBeInTheDocument();
    expect(screen.queryByRole("menuitem")).toBeNull();
  });

  it("edits a section with Save off until something changed, and sends it with the version", async () => {
    const saved = iepProgram({ version: 2, content: { ...iepProgram().content, IDENTITY: { need_basis: "IDENTIFIED" as never, placement: null } } });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.IDENTITY)]: [ok(saved)] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    await edit(IepProgramSection.IDENTITY);
    // Save is in the bar at the foot of the page, not in the section.
    const save = screen.getByRole("button", { name: IepProgramText.SAVE });
    expect(save).toBeDisabled();
    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getAllByRole("radio")[0]!);
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toMatchObject({ expected_version: 1, data: { need_basis: "IDENTIFIED", placement: null } });
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: IepProgramText.SAVE })).toBeNull());
  });

  it("throws away what was typed on Cancel", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    await edit(IepProgramSection.IDENTITY);
    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getAllByRole("radio")[1]!);
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.CANCEL }));

    expect(within(section(IepProgramSection.IDENTITY)).queryAllByRole("radio")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: IepProgramText.SAVE })).toBeNull();
    expect(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.EDIT })).toBeInTheDocument();
  });

  it("has no Send button: Done at the top right of a section stays off until it is filled, and the section still empty has a border", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.queryByRole("button", { name: IepProgramText.SUBMIT })).toBeNull();
    expect(screen.queryByText("Mark each section Done. The last one sends the Plan IEP to the coordinator.")).toBeNull();
    expect(within(section(IepProgramSection.IDENTITY)).queryByRole("button", { name: `${TITLE.IDENTITY} ${IepProgramText.SECTION_ACTIONS}` })).toBeNull();
    expect(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.EDIT })).toBeInTheDocument();
    const done = within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.DONE });
    expect(done).toBeDisabled();
    expect(done.closest("header")).not.toBeNull();
    expect(document.getElementById("program-IDENTITY")!.classList.contains("needed")).toBe(true);
    // The team comes from Central and is not marked Done.
    await show(IepProgramSection.TEAM);
    expect(within(section(IepProgramSection.TEAM)).queryByRole("button", { name: IepProgramText.DONE })).toBeNull();
  });

  it("marks a section Done and goes on to the next one, and reopens a done section after asking", async () => {
    const filled = iepProgram({ content: completeContent() });
    const fetch = mockApi({
      [LIST]: [ok(programList())],
      [CATALOG_PATH]: [ok({ items: CATALOG })],
      [PROGRAM]: [ok(filled)],
      [iepProgramCommandPath(PROGRAM_ID)]: [ok({ ...filled, version: 2, done_sections: [IepProgramSection.IDENTITY] }), ok({ ...filled, version: 3 })],
    });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.DONE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, command: IepProgramCommand.MARK_DONE, section: IepProgramSection.IDENTITY });
    expect(await screen.findByText("2 of 9 · IEP Team")).toBeInTheDocument();
    expect(screen.getByText("1 of 7 Required Sections Done")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: IepProgramText.PREVIOUS }));
    const identity = within(section(IepProgramSection.IDENTITY));
    expect(identity.getByText(IepProgramText.DONE_BADGE)).toBeInTheDocument();
    expect(identity.queryByRole("button", { name: IepProgramText.DONE })).toBeNull();
    await menu(IepProgramSection.IDENTITY);
    expect(screen.queryByRole("menuitem", { name: IepProgramText.EDIT })).toBeNull();
    await userEvent.click(screen.getByRole("menuitem", { name: IepProgramText.REOPEN_SECTION }));
    await vi.waitFor(() => expect(confirm.request).toMatchObject({ title: "Reopen Student Identity?", confirmLabel: IepProgramText.REOPEN_SECTION_CONFIRM }));
    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(2));
    expect(JSON.parse(String((calls(fetch, "POST")[1]![1] as RequestInit).body))).toEqual({ expected_version: 2, command: IepProgramCommand.REOPEN_SECTION, section: IepProgramSection.IDENTITY });
  });

  it("asks before the last required section is marked Done, since that sends the Plan IEP to the coordinator", async () => {
    const sixDone = iepProgram({ content: completeContent(), done_sections: REQUIRED.filter((key) => key !== IepProgramSection.HOME) });
    const fetch = mockApi({
      [LIST]: [ok(programList())],
      [CATALOG_PATH]: [ok({ items: CATALOG })],
      [PROGRAM]: [ok(sixDone)],
      [iepProgramCommandPath(PROGRAM_ID)]: [ok({ ...sixDone, version: 2, status: IepProgramStatus.IN_REVIEW, can_write: false, done_sections: REQUIRED })],
    });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.HOME);

    await userEvent.click(within(section(IepProgramSection.HOME)).getByRole("button", { name: IepProgramText.DONE }));
    await vi.waitFor(() => expect(confirm.request).toMatchObject({ title: IepProgramText.LAST_DONE_TITLE, confirmLabel: IepProgramText.LAST_DONE_CONFIRM }));
    expect(calls(fetch, "POST")).toHaveLength(0);
    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, command: IepProgramCommand.MARK_DONE, section: IepProgramSection.HOME });
    expect(screen.queryByText("The IEP is with the coordinator. It is written again only after it is sent back.")).toBeNull();
  });

  it("has no card of the IEP document any more, since the reports of the semester hold the way to its sheet, and no Print icon in the title", async () => {
    for (const permissions of [[Permission.USE, Permission.IEP_READ], WRITER]) {
      as(permissions);
      mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ can_write: false }))] });
      render(ProgramPage);
      await screen.findByRole("heading", { name: IepProgramText.TITLE });

      expect(screen.queryByRole("region", { name: "IEP Document" })).toBeNull();
      // The semester report is in the IEP Semester tab, not under the plan.
      expect(screen.queryByRole("region", { name: IepProgramText.SEMESTER_REPORT })).toBeNull();
      expect(screen.queryByRole("link", { name: "Open IEP Sheet" })).toBeNull();
      expect(screen.queryByRole("button", { name: IepPrintText.PRINT })).toBeNull();
      cleanup();
    }
  });

  it("lets the coordinator approve what waits, and asks the reason before sending it back", async () => {
    as(MANAGER);
    const waiting = iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_manage: true, can_record_consent: true, content: completeContent() });
    const fetch = mockApi({
      [LIST]: [ok(programList())],
      [CATALOG_PATH]: [ok({ items: CATALOG })],
      [PROGRAM]: [ok(waiting)],
      [iepProgramCommandPath(PROGRAM_ID)]: [ok(iepProgram({ ...waiting, status: IepProgramStatus.DRAFT, version: 2 }))],
    });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.getByRole("button", { name: IepProgramText.APPROVE }).closest("section")).toHaveAccessibleName(IepProgramText.REVIEW);
    expect(screen.queryByRole("button", { name: IepProgramText.DONE })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: IepProgramText.RETURN }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: IepProgramText.RETURN });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByLabelText(IepProgramText.REASON_LABEL), "Add strategies");
    await userEvent.click(confirm);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, command: IepProgramCommand.RETURN, reason: "Add strategies" });
  });

  it("offers Edit on a section only to who may edit it: nothing to a reader, the consent to the coordinator once it is sent", async () => {
    as([Permission.USE, Permission.IEP_READ]);
    mockApi({ [LIST]: [ok(programList({ can_create: false }))], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ can_write: false }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.queryByRole("button", { name: `${TITLE.IDENTITY} ${IepProgramText.SECTION_ACTIONS}` })).toBeNull();
    expect(screen.queryByRole("button", { name: IepProgramText.DONE })).toBeNull();
    cleanup();

    as(MANAGER);
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_manage: true, can_record_consent: true }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await menu(IepProgramSection.IDENTITY);
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([IepNoteText.ADD]);
    await userEvent.keyboard("{Escape}");
    await show(IepProgramSection.CONSENT);
    expect(within(section(IepProgramSection.CONSENT)).getByRole("button", { name: IepProgramText.EDIT })).toBeInTheDocument();
  });

  it("shows the identity and the team from Central as they are, read only, and says where Central has no one", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    const identity = section(IepProgramSection.IDENTITY);
    expect(within(identity).getByText("2012-03-14")).toBeInTheDocument();
    expect(within(identity).getByText(/14 years 8 months/)).toBeInTheDocument();
    expect(within(identity).getByText("Jl. Merpati No. 12, Ciputat")).toBeInTheDocument();
    expect(within(identity).getByText("08121234567")).toBeInTheDocument();
    expect(within(identity).getByText("Female")).toBeInTheDocument();
    expect(within(identity).getByText("Raden Soerjo (Father)")).toBeInTheDocument();
    // The unit of the student is in the heading, as the document says "Junior High".
    expect(screen.getByText("Junior High")).toBeInTheDocument();
    // Editing the identity offers only what is written here: why the IEP and the placement.
    await edit(IepProgramSection.IDENTITY);
    expect(within(identity).queryByLabelText(IepProgramFieldText.ADDRESS)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.PHONE)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.BIRTH_DATE)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.GENDER)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.PARENTS)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.CANCEL }));

    const team = within(await show(IepProgramSection.TEAM)).getByRole("table");
    expect(within(team).getByText("Mahrukh Bashir")).toBeInTheDocument();
    expect(within(team).getByText(/Raden Soerjo/)).toBeInTheDocument();
    expect(within(team).getByText(IepProgramText.NOT_ASSIGNED)).toBeInTheDocument();
  });

  it("has no index of the sections beside them, and no list of semesters", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content: startedContent() }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    expect(screen.queryByRole("navigation", { name: IepProgramText.INDEX })).toBeNull();
    expect(screen.queryByRole("region", { name: IepProgramText.SEMESTERS })).toBeNull();
  });

  it("shows Save and Cancel at the foot of the section only while it is edited, in place of Previous and Next", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.queryByRole("button", { name: IepProgramText.SAVE })).toBeNull();

    await edit(IepProgramSection.IDENTITY);

    const identity = within(section(IepProgramSection.IDENTITY));
    expect(identity.getByRole("button", { name: IepProgramText.SAVE })).toBeInTheDocument();
    expect(identity.getByText(/Editing Student Identity/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepProgramText.NEXT })).toBeNull();
    expect(screen.queryByRole("button", { name: IepProgramText.DONE })).toBeNull();
    expect(screen.queryByRole("button", { name: `${TITLE.IDENTITY} ${IepProgramText.SECTION_ACTIONS}` })).toBeNull();
  });

  const sentGoals = (fetch: ReturnType<typeof vi.fn>) => sent(fetch, "PUT").data as IepProgramContent["GOALS"];
  const openGoals = async (content = completeContent(), handlers = {}, catalog = CATALOG) => {
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: catalog })], [PROGRAM]: [ok(iepProgram({ content }))], ...handlers });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.GOALS);
    return fetch;
  };
  const goalsCard = () => within(section(IepProgramSection.GOALS));
  const press = (name: string) => userEvent.click(goalsCard().getByRole("button", { name }));
  const pick = (name: RegExp | string) => userEvent.click(goalsCard().getByRole("tab", { name }));
  const LEARNING = { expectation: "Works more and more alone", strategies: ["Short written instructions"], assessments: ["Portfolio"] };
  const withStrategies = () => {
    const content = completeContent();
    content.GOALS.goals[0]!.short_goals[0]!.strategies = [{ title: "Read aloud", description: "Reads aloud with the teacher" }, { title: "Word cards", description: "Sorts the cards" }];
    return content;
  };

  it("offers only a long term goal while the plan has none, and a short term goal once there is one to write it under", async () => {
    await openGoals(emptyContent());
    expect(goalsCard().getByText(IepProgramText.NO_GOAL_MESSAGE)).toBeInTheDocument();
    expect(goalsCard().getAllByRole("button", { name: /^Add/ })).toHaveLength(1);

    await press(IepProgramText.ADD_LONG_GOAL);
    expect(goalsCard().getByLabelText(IepProgramFieldText.LONG_GOAL_TEXT)).toHaveFocus();
    expect(goalsCard().getByRole("button", { name: IepProgramText.ADD_SHORT_GOAL })).toBeInTheDocument();
  });

  it("asks for no area in a long term goal, so one can be added whatever the lists of the school hold", async () => {
    await openGoals(emptyContent(), {}, []);
    await press(IepProgramText.ADD_LONG_GOAL);
    expect(goalsCard().getByLabelText(IepProgramFieldText.LONG_GOAL_TEXT)).toHaveFocus();
    expect(goalsCard().queryByText(IepProgramFieldText.AREA)).toBeNull();
  });

  it("edits one long term goal at a time under its tab, and takes one out with its icon", async () => {
    await openGoals();
    await press(IepProgramText.ADD_LONG_GOAL);
    expect(goalsCard().getAllByRole("tab")).toHaveLength(3);
    expect(goalsCard().getByRole("tab", { name: /^Goal 2/ })).toHaveAttribute("aria-selected", "true");
    expect(goalsCard().getByRole("heading", { name: "Long Term Goal 2" })).toBeInTheDocument();

    await press(`${IepProgramText.REMOVE} ${IepProgramFieldText.LONG_GOAL} 2`);
    expect(goalsCard().getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual(["Goal 1", IepProgramFieldText.LEARNING]);
    expect(goalsCard().getByRole("heading", { name: "Long Term Goal 1" })).toBeInTheDocument();
  });

  it("adds a short term goal to the goal under its tab and a strategy to the short term goal that is open, and sends each in its place", async () => {
    const fetch = await openGoals(completeContent(), { [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.GOALS)]: [ok(iepProgram({ version: 2 }))] });
    await press(IepProgramText.ADD_LONG_GOAL);
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.LONG_GOAL_TEXT), "Follows steps");
    await press(IepProgramText.ADD_SHORT_GOAL);
    expect(goalsCard().getByLabelText(IepProgramFieldText.SHORT_GOAL_TEXT)).toHaveFocus();
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.SHORT_GOAL_TEXT), "Follows two steps");
    await press(IepProgramText.ADD_SHORT_GOAL);
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.SHORT_GOAL_TEXT), "Follows three steps");
    await press(`${IepProgramText.ADD_STRATEGY} 2.2`);
    expect(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toHaveFocus();
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TITLE), "Step cards");
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TEXT), "Shows a card for each step");
    await press(IepProgramText.SAVE);

    const sent = sentGoals(fetch);
    expect(sent.goals[0]!.short_goals).toHaveLength(1);
    expect(sent.goals[1]!.short_goals.map((short) => [short.statement, short.strategies])).toEqual([
      ["Follows two steps", []],
      ["Follows three steps", [{ title: "Step cards", description: "Shows a card for each step" }]],
    ]);
    // The learning expectations nobody wrote are not sent.
    expect(sent.learning).toEqual([]);
  });

  it("keeps one strategy open at a time with the titles of the others in sight, and what was typed stays when it is closed", async () => {
    await openGoals(withStrategies());
    expect(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toHaveValue("Read aloud");
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TITLE), " daily");

    await userEvent.click(goalsCard().getByRole("button", { name: /Word cards/ }));
    expect(goalsCard().getAllByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toHaveLength(1);
    expect(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toHaveValue("Word cards");
    expect(goalsCard().getByText("Read aloud daily")).toBeInTheDocument();

    // Taking out the one above leaves the open one open.
    await press(`${IepProgramText.REMOVE} Strategy 1.1.1`);
    expect(goalsCard().getByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toHaveValue("Word cards");
    await press(`${IepProgramText.REMOVE} Strategy 1.1.1`);
    expect(goalsCard().queryByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toBeNull();
  });

  it("opens the form on the short term goal whose Edit was pressed in the table", async () => {
    const content = completeContent();
    const goal = content.GOALS.goals[0]!;
    goal.short_goals.push({ ...goal.short_goals[0]!, id: "a0a00000-0000-4000-8000-0000000000ab", number: "1.2", statement: "Reads a page", strategies: [] });
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.GOALS);
    await press(`${IepProgramText.SHORT_GOAL_ACTIONS} 1.2`);
    await userEvent.click(screen.getByRole("menuitem", { name: IepProgramText.EDIT }));

    expect(goalsCard().getByLabelText(IepProgramFieldText.SHORT_GOAL_TEXT)).toHaveValue("Reads a page");
  });

  it("marks the tabs that hold Save back and names them at the foot, spaces alone being no words", async () => {
    await openGoals();
    await press(IepProgramText.ADD_LONG_GOAL);
    const dotOf = (name: RegExp) => within(goalsCard().getByRole("tab", { name })).queryByRole("img");
    expect(dotOf(/^Goal 1/)).toBeNull();
    expect(dotOf(/^Goal 2/)).not.toBeNull();
    expect(goalsCard().getByText(`${IepProgramText.TO_FINISH} Goal 2`)).toBeInTheDocument();

    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.LONG_GOAL_TEXT), "   ");
    expect(goalsCard().getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.LONG_GOAL_TEXT), "Follows steps");
    expect(dotOf(/^Goal 2/)).toBeNull();
    expect(goalsCard().getByRole("button", { name: IepProgramText.SAVE })).toBeEnabled();
  });

  it("writes the learning expectations in a form that is there from the start, and asks for the expectation once a list is filled", async () => {
    const fetch = await openGoals(completeContent(), { [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.GOALS)]: [ok(iepProgram({ version: 2 }))] });
    await pick(IepProgramFieldText.LEARNING);
    expect(goalsCard().getByText(IepProgramText.LEARNING_LEAD)).toBeInTheDocument();
    expect(goalsCard().queryByRole("button", { name: IepProgramText.ADD_LONG_GOAL })).toBeNull();

    await userEvent.type(goalsCard().getByLabelText(IepProgramText.ADD_LEARNING_STRATEGY), `${LEARNING.strategies[0]}{Enter}`);
    expect(goalsCard().getByText(`${IepProgramText.TO_FINISH} ${IepProgramFieldText.LEARNING}`)).toBeInTheDocument();
    await userEvent.type(goalsCard().getByLabelText(IepProgramText.ADD_ASSESSMENT_METHOD), `${LEARNING.assessments[0]}{Enter}`);
    await userEvent.type(goalsCard().getByLabelText(IepProgramFieldText.EXPECTATION), LEARNING.expectation);
    await press(IepProgramText.SAVE);

    const sent = sentGoals(fetch);
    expect(sent.learning).toEqual([LEARNING]);
    expect(sent.goals).toHaveLength(1);
  });

  it("keeps every learning expectation of an older plan that holds more than one", async () => {
    const content = completeContent();
    content.GOALS.learning = [LEARNING, { expectation: "Asks for help", strategies: [], assessments: [] }];
    const fetch = await openGoals(content, { [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.GOALS)]: [ok(iepProgram({ version: 2 }))] });
    await pick(IepProgramFieldText.LEARNING);
    const second = within(goalsCard().getByRole("region", { name: `${IepProgramFieldText.LEARNING} 2` }));
    await userEvent.type(second.getByLabelText(IepProgramFieldText.EXPECTATION), " early");
    await press(IepProgramText.SAVE);

    expect(sentGoals(fetch).learning).toEqual([LEARNING, { expectation: "Asks for help early", strategies: [], assessments: [] }]);
  });

  it("reads one long term goal at a time under its tab, with every strategy in full, and the learning expectations under the last tab", async () => {
    const content = withStrategies();
    content.GOALS.goals.push({ ...content.GOALS.goals[0]!, id: "a0a00000-0000-4000-8000-0000000000aa", number: "2", statement: "Follows steps", short_goals: [] });
    content.GOALS.learning = [LEARNING];
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const goals = within(await show(IepProgramSection.GOALS));

    expect(goals.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual(["Goal 1", "Goal 2", IepProgramFieldText.LEARNING]);
    const table = goals.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim()).slice(0, 3)).toEqual([IepProgramText.NO, IepProgramFieldText.SHORT_GOAL, IepProgramText.STRATEGIES]);
    for (const words of ["Read aloud", "Reads aloud with the teacher", "Word cards", "Sorts the cards"]) expect(within(table).getByText(words)).toBeInTheDocument();

    await pick("Goal 2");
    expect(goals.getByText("Follows steps")).toBeInTheDocument();
    expect(goals.getByText(`${IepProgramFieldText.LONG_GOAL} 2`)).toBeInTheDocument();
    expect(goals.queryByRole("table")).toBeNull();

    await pick(IepProgramFieldText.LEARNING);
    for (const words of [LEARNING.expectation, LEARNING.strategies[0]!, LEARNING.assessments[0]!]) expect(goals.getByText(words)).toBeInTheDocument();
    expect(goals.queryByRole("textbox")).toBeNull();
  });

  it("takes every level of the goals away with the same icon at the right of its heading", async () => {
    await openGoals(withStrategies());
    for (const [heading, icon] of [
      ["Long Term Goal 1", `${IepProgramText.REMOVE} Long Term Goal 1`],
      [/^1\.1 Short Term Goal/, `${IepProgramText.REMOVE} Short Term Goal 1.1`],
      [/^1 Strategy/, `${IepProgramText.REMOVE} Strategy 1.1.1`],
    ] as const) {
      const header = goalsCard().getByRole("heading", { name: heading }).parentElement!;
      expect(within(header).getByRole("button", { name: icon })).toBeInTheDocument();
    }
  });

  it("writes a scheduled service by its days, whether it follows the services, and a duration and frequency that may be the timetable's, and sends them", async () => {
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SCHEDULE)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.SCHEDULE);
    const schedule = within(section(IepProgramSection.SCHEDULE));

    await userEvent.click(schedule.getByRole("button", { name: IepProgramText.ADD_SERVICE }));
    await userEvent.type(schedule.getByLabelText(IepProgramFieldText.SERVICE_NAME), "One on one");
    // Pressed from the end of the week back, the days still come in the order of the week; pressing one again takes it off.
    for (const day of ["Friday", "Thursday", "Wednesday", "Tuesday", "Monday", "Sunday"]) await userEvent.click(schedule.getByRole("button", { name: day }));
    await userEvent.click(schedule.getByRole("button", { name: "Sunday" }));
    // Said under the days and in the row of the service.
    expect(schedule.getAllByText("Monday to Friday")).toHaveLength(2);
    expect(schedule.getByRole("button", { name: "Monday" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(schedule.getByRole("switch", { name: IepProgramFieldText.MODIFICATION }));
    await userEvent.type(schedule.getByLabelText(IepProgramFieldText.FROM, { selector: "#program-schedule-duration-0-from" }), "30");
    await userEvent.type(schedule.getByLabelText(IepProgramFieldText.UP_TO, { selector: "#program-schedule-duration-0-to" }), "40");
    await userEvent.click(within(schedule.getByRole("group", { name: IepProgramFieldText.FREQUENCY })).getByRole("switch", { name: IepProgramFieldText.AS_TIMETABLE }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data.services[0]).toEqual({
      name: "One on one",
      days: ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],
      modification: true,
      accommodation: false,
      duration: { from: 30, to: 40, unit: "MINUTES" },
      frequency: "TIMETABLE",
      location: "",
      focus: "",
    });
  });

  it("reads a scheduled service in the order of the document, leaving out what was not set", async () => {
    const content = iepProgram().content;
    content.SCHEDULE.services = [{ name: "Weekly reflection", days: ["FRIDAY" as never], modification: true, accommodation: false, duration: { from: 5, to: 10, unit: "MINUTES" as never }, frequency: "TIMETABLE" as never, location: "Special room", focus: "" }];
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.SCHEDULE);

    const service = within(screen.getByRole("article", { name: "Weekly reflection" }));
    expect(service.getAllByRole("term").map((term) => term.textContent)).toEqual([IepProgramFieldText.DAYS, IepProgramFieldText.DURATION, IepProgramFieldText.FREQUENCY, IepProgramFieldText.LOCATION, IepProgramFieldText.MODIFICATION]);
    expect(service.getByText("Every Friday")).toBeInTheDocument();
    expect(service.getByText("Nothing is marked Modification in Services yet.")).toBeInTheDocument();
    expect(service.getByText("5 to 10 minutes")).toBeInTheDocument();
    expect(service.getByText(IepProgramFieldText.AS_TIMETABLE)).toBeInTheDocument();
  });

  const SERVICE = { name: "One on one", days: ["MONDAY" as never], modification: true, accommodation: true, duration: null, frequency: null, location: "", focus: "" };
  const openSchedule = async (services: IepProgramContent["SCHEDULE"]["services"], stated = iepProgram().content.SERVICES) => {
    const content = { ...iepProgram().content, SERVICES: stated };
    content.SCHEDULE.services = services;
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.SCHEDULE);
    return within(section(IepProgramSection.SCHEDULE));
  };
  const opened = (schedule: Awaited<ReturnType<typeof openSchedule>>) => schedule.getAllByRole("group", { name: /^(Service|Item) \d$/ }).map((row) => within(row).getAllByRole("button")[0]!.getAttribute("aria-expanded"));

  it("folds the scheduled services with one open at a time, and says which one still holds Save back", async () => {
    const schedule = await openSchedule([SERVICE, { ...SERVICE, name: "Small group", days: ["TUESDAY" as never, "THURSDAY" as never] }]);
    expect(opened(schedule)).toEqual(["true", "false"]);
    const second = within(schedule.getByRole("group", { name: "Service 2" }));
    expect(second.getByText("Small group")).toBeInTheDocument();
    expect(second.getByText("Tuesday, Thursday")).toBeInTheDocument();

    await userEvent.click(second.getAllByRole("button")[0]!);
    expect(opened(schedule)).toEqual(["false", "true"]);
    await userEvent.click(schedule.getByRole("button", { name: IepProgramText.ADD_SERVICE }));
    expect(opened(schedule)).toEqual(["false", "false", "true"]);
    expect(schedule.getByLabelText(IepProgramFieldText.SERVICE_NAME)).toHaveFocus();
    // Spaces are no name, as the server says.
    await userEvent.type(schedule.getByLabelText(IepProgramFieldText.SERVICE_NAME), "  ");
    expect(schedule.getByText(`${IepProgramText.TO_FINISH} Service 3`)).toBeInTheDocument();
    expect(schedule.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();

    // Taking out one above keeps the same service open.
    await userEvent.click(schedule.getByRole("button", { name: `${IepProgramText.REMOVE_SERVICE} 1` }));
    expect(opened(schedule)).toEqual(["false", "true"]);
    await userEvent.click(schedule.getByRole("button", { name: `${IepProgramText.REMOVE_SERVICE} 2` }));
    expect(opened(schedule)).toEqual(["false"]);
    expect(schedule.getByRole("button", { name: IepProgramText.SAVE })).toBeEnabled();
  });

  it("puts the words of the timetable in place of the numbers, and the numbers back once it is off", async () => {
    const schedule = await openSchedule([{ ...SERVICE, duration: "TIMETABLE" as never }]);
    const duration = within(schedule.getByRole("group", { name: IepProgramFieldText.DURATION }));
    expect(duration.queryByRole("spinbutton")).toBeNull();
    expect(duration.getAllByText(IepProgramFieldText.AS_TIMETABLE)).toHaveLength(2);

    await userEvent.click(duration.getByRole("switch", { name: IepProgramFieldText.AS_TIMETABLE }));
    expect(duration.getAllByRole("spinbutton")).toHaveLength(2);
  });

  it("shows what the session points at in Services, and says so without holding Save back when nothing is marked there", async () => {
    const stated = emptyContent().SERVICES;
    stated.subjects = [{ subject_id: null, subject: "Matematika", adaptation: IepAdaptation.ACCOMMODATION }];
    stated.accommodations.environment = ["Quiet corner"];
    const schedule = await openSchedule([{ ...SERVICE, accommodation: false }], stated);
    expect(schedule.getByText("Nothing is marked Modification in Services yet.")).toBeInTheDocument();

    await userEvent.click(schedule.getByRole("switch", { name: IepProgramFieldText.ACCOMMODATION }));
    await userEvent.click(schedule.getByRole("button", { name: `2 ${IepProgramText.IN_SERVICES}` }));
    const list = within(screen.getByRole("dialog", { name: /^Accommodation/ }));
    expect(list.getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Matematika", "Quiet corner"]);
    expect(schedule.getByRole("button", { name: IepProgramText.SAVE })).toBeEnabled();

    await userEvent.click(schedule.getByRole("switch", { name: IepProgramFieldText.MODIFICATION }));
    expect(schedule.queryByText(/Nothing is marked/)).toBeNull();
  });

  it("copies the instructional accommodations into the learning strategies once each, then has nothing left to copy", async () => {
    const content = completeContent();
    content.SERVICES.accommodations.instructional = ["Daily planner", "short written instructions"];
    content.GOALS.learning = [LEARNING];
    const fetch = await openGoals(content, { [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.GOALS)]: [ok(iepProgram({ version: 2 }))] });
    await pick(IepProgramFieldText.LEARNING);

    await press(IepProgramText.COPY_ACCOMMODATIONS);
    expect(goalsCard().getByRole("button", { name: IepProgramText.COPY_ACCOMMODATIONS })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sentGoals(fetch).learning[0]!.strategies).toEqual(["Short written instructions", "Daily planner"]);
  });

  const openMeasures = async (measures: IepProgramContent["MEASURES"], catalog = CATALOG) => {
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: catalog })], [PROGRAM]: [ok(iepProgram({ content: { ...iepProgram().content, MEASURES: measures } }))], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.MEASURES)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.MEASURES);
    return { fetch, card: () => within(section(IepProgramSection.MEASURES)) };
  };

  it("reads how progress is measured as the methods with the other evidence among them, and how the parents are told", async () => {
    const { card } = await openMeasures({ methods: ["Portofolio", "Pengamatan"], other: "Reading journal", communication: [] });

    expect(card().getAllByRole("term").map((term) => term.textContent)).toEqual([IepProgramFieldText.METHODS, IepProgramFieldText.COMMUNICATION]);
    const [methods, told] = card().getAllByRole("definition");
    expect(methods).toHaveTextContent(`${IepProgramFieldText.OTHER}Reading journal`);
    expect(told).toHaveTextContent(IepProgramText.NOTHING_YET);
    expect(card().getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Portofolio", "Pengamatan"]);
    expect(card().getAllByText(IepProgramText.NOTHING_YET)).toHaveLength(1);
  });

  it("chooses the evaluation methods, writes other evidence and sends them, and says when a list of the school is empty", async () => {
    const { fetch, card } = await openMeasures({ methods: [], other: "", communication: [] });
    await edit(IepProgramSection.MEASURES);
    // The fixture list has no way to tell the parents.
    expect(card().getByText(IepProgramText.EMPTY_CHOICES)).toBeInTheDocument();

    await userEvent.click(card().getByRole("checkbox", { name: "Portofolio" }));
    await userEvent.type(within(card().getByRole("group", { name: new RegExp(IepProgramFieldText.METHODS) })).getByLabelText(IepProgramFieldText.OTHER), "Journal");
    await userEvent.click(card().getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data).toEqual({ methods: ["Portofolio"], other: "Journal", communication: [] });
  });

  it("stops adding services at the most the server takes", async () => {
    const schedule = await openSchedule(Array.from({ length: LIMITS.IEP_PROGRAM_SERVICES_MAX }, () => ({ ...SERVICE })));
    expect(schedule.getByRole("button", { name: IepProgramText.ADD_SERVICE })).toBeDisabled();
  });

  it("writes the support at home as items with a heading and a text, reads them as a table of headings, and takes one away with its icon", async () => {
    const content = iepProgram().content;
    content.HOME.items = [{ title: "Focus when doing a task", text: "Set one simple target at the start." }, { title: "", text: "Rest when tired." }];
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.HOME)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const home = () => screen.getByRole("region", { name: /Partnership and Support at Home/ });
    await show(IepProgramSection.HOME);
    const [, first, second] = within(home()).getAllByRole("row");
    expect(within(first!).getByRole("rowheader")).toHaveTextContent("Focus when doing a task");
    expect(within(first!).getByRole("cell")).toHaveTextContent("Set one simple target at the start.");
    // One written before the heading was asked for is still read.
    expect(within(second!).getByRole("cell")).toHaveTextContent("Rest when tired.");

    await edit(IepProgramSection.HOME);
    expect(within(home()).getByText("2/20")).toBeInTheDocument();
    await userEvent.click(within(home()).getByRole("button", { name: `${IepProgramText.REMOVE_ITEM} 2` }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data).toEqual({ items: [{ title: "Focus when doing a task", text: "Set one simple target at the start." }] });
  });

  it("folds the items for home with one open at a time, and asks each for a heading and a text before Save", async () => {
    const content = iepProgram().content;
    content.HOME.items = [{ title: "Reading together", text: "Ten minutes a night." }, { title: "", text: "Rest when tired." }];
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.HOME);
    await edit(IepProgramSection.HOME);
    const home = within(section(IepProgramSection.HOME));
    expect(opened(home)).toEqual(["true", "false"]);
    expect(within(home.getByRole("group", { name: "Item 2" })).getByText("Rest when tired.")).toBeInTheDocument();

    await userEvent.click(home.getByRole("button", { name: IepProgramText.ADD_ITEM }));
    expect(opened(home)).toEqual(["false", "false", "true"]);
    expect(home.getByLabelText(IepProgramFieldText.ITEM_TITLE)).toHaveFocus();
    // Spaces are no text, as the server says.
    await userEvent.type(home.getByLabelText(IepProgramFieldText.ITEM_TEXT), "  ");
    expect(home.getByText(`${IepProgramText.TO_FINISH} Item 2, Item 3`)).toBeInTheDocument();
    expect(home.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();

    await userEvent.type(home.getByLabelText(IepProgramFieldText.ITEM_TEXT), "Play outside");
    expect(home.getByText(`${IepProgramText.TO_FINISH} Item 2, Item 3`)).toBeInTheDocument();
    await userEvent.type(home.getByLabelText(IepProgramFieldText.ITEM_TITLE), "   ");
    expect(home.getByText(`${IepProgramText.TO_FINISH} Item 2, Item 3`)).toBeInTheDocument();
    await userEvent.type(home.getByLabelText(IepProgramFieldText.ITEM_TITLE), "Outdoors");
    await userEvent.click(within(home.getByRole("group", { name: "Item 2" })).getByRole("button", { name: /Rest when tired/ }));
    await userEvent.type(home.getByLabelText(IepProgramFieldText.ITEM_TITLE), "Rest");
    expect(home.getByRole("button", { name: IepProgramText.SAVE })).toBeEnabled();
    for (const number of [3, 2, 1]) await userEvent.click(home.getByRole("button", { name: `${IepProgramText.REMOVE_ITEM} ${number}` }));
    expect(home.getByText(IepProgramText.NO_ITEM_TITLE)).toBeInTheDocument();
  });

  it("reads the performance areas as a table for each list, and says which list is empty", async () => {
    const content = iepProgram().content;
    content.PERFORMANCE = { assessments: "Reading check", strengths: [{ area: "Reading", text: "Reads alone" }], needs: [{ area: "Focus", text: "Loses focus" }], impacts: [] };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const card = within(await show(IepProgramSection.PERFORMANCE));

    const table = within(card.getByRole("table", { name: IepProgramFieldText.STRENGTHS }));
    expect(table.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([IepProgramFieldText.AREA, IepProgramFieldText.DESCRIPTION]);
    expect(table.getByRole("rowheader")).toHaveTextContent("Reading");
    expect(table.getByRole("cell")).toHaveTextContent("Reads alone");
    expect(card.getAllByRole("table")).toHaveLength(2);
    expect(within(card.getByRole("region", { name: IepProgramFieldText.IMPACT })).getByText(IepProgramText.NOTHING_YET)).toBeInTheDocument();
  });

  it("lets the SE teacher pull it back from the header after asking, then send it again when nothing changed", async () => {
    const waiting = iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_pull_back: true, done_sections: REQUIRED, content: completeContent() });
    const back = iepProgram({ version: 2, done_sections: REQUIRED, content: completeContent() });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(waiting)], [iepProgramCommandPath(PROGRAM_ID)]: [ok(back), ok({ ...waiting, version: 3 })] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    await userEvent.click(screen.getByRole("button", { name: IepProgramText.PULL_BACK }));
    expect(confirm.request?.title).toBe(IepProgramText.PULL_BACK_TITLE);
    confirm.answer(false);
    await Promise.resolve();
    expect(calls(fetch, "POST")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.PULL_BACK }));
    confirm.answer(true);
    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, command: IepProgramCommand.PULL_BACK });

    await userEvent.click(await screen.findByRole("button", { name: IepProgramText.SUBMIT }));
    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(2));
    expect(JSON.parse(String((calls(fetch, "POST")[1]![1] as RequestInit).body))).toEqual({ expected_version: 2, command: IepProgramCommand.SUBMIT });
  });

  const openConsent = async (consent: IepProgramContent["CONSENT"]) => {
    const program = iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_record_consent: true, content: { ...completeContent(), CONSENT: consent } });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(program)], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.CONSENT)]: [ok({ ...program, version: 2 })] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.CONSENT);
    return { fetch, card: within(section(IepProgramSection.CONSENT)) };
  };

  it("records the consent whole: Save waits for the decision, the name and the date, and the foot names what is missing", async () => {
    const { fetch, card } = await openConsent({ decision: null, name: "", date: null });
    expect(card.getByText(IepProgramText.CONSENT_NONE)).toBeInTheDocument();
    await edit(IepProgramSection.CONSENT);
    expect(card.getByText(`${IepProgramText.TO_FINISH} Decision, Full Name, Date`)).toBeInTheDocument();

    await userEvent.type(card.getByLabelText(IepProgramFieldText.FULL_NAME), "Raden Soerjo");
    await userEvent.click(card.getByRole("radio", { name: "Agrees with the IEP" }));
    expect(card.getByText(`${IepProgramText.TO_FINISH} Date`)).toBeInTheDocument();
    expect(card.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();
    await userEvent.type(card.getByLabelText(IepProgramFieldText.DATE), "2026-11-23");
    await userEvent.click(card.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data).toEqual({ decision: "AGREE", name: "Raden Soerjo", date: "2026-11-23" });
  });

  it("reads the consent as the decision, who gave it and when", async () => {
    const { card } = await openConsent({ decision: "DISAGREE" as never, name: "Raden Soerjo", date: "2026-11-23" });
    expect(card.getAllByRole("definition").map((item) => item.textContent)).toEqual(["Does not agree with the IEP", "Raden Soerjo", "2026-11-23"]);
  });

  it("stops adding items for home at the most the server takes", async () => {
    const content = iepProgram().content;
    content.HOME.items = Array.from({ length: LIMITS.IEP_PROGRAM_POINTS_MAX }, (_, index) => ({ title: "", text: `Item text ${index}` }));
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.HOME);
    await edit(IepProgramSection.HOME);
    expect(within(section(IepProgramSection.HOME)).getByRole("button", { name: IepProgramText.ADD_ITEM })).toBeDisabled();
  });

  it("reads the team as a table nobody writes, with the semester's first day as the start of the IEP, and no note about where it comes from", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    const team = await show(IepProgramSection.TEAM);
    expect(within(team).queryByRole("button", { name: `${TITLE.TEAM} ${IepProgramText.SECTION_ACTIONS}` })).toBeNull();
    expect(within(team).getByText("2026-07-01")).toBeInTheDocument();
    expect(screen.queryByText(/From Central/)).toBeNull();
  });

  it("chooses class subjects and lets the teacher write non-academic services", async () => {
    const saved = iepProgram({ version: 2 });
    const program = iepProgram({ student: { ...iepProgram().student, class_id: CLASS_ID }, class_subjects: [{ id: "5d2c0000-0000-4000-8000-000000000011", name: "Matematika" }] });
    const fetch = mockApi({
      [LIST]: [ok(programList())],
      [CATALOG_PATH]: [ok({ items: CATALOG })],
      [PROGRAM]: [ok(program)],
      [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SERVICES)]: [ok(saved)],
    });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.SERVICES);

    await userEvent.click(within(services()).getByRole("button", { name: /Add Subject/ }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Matematika"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Matematika" }));
    // Every subject of the class is in: there is nothing left to add.
    expect(within(services()).getByRole("button", { name: IepProgramText.ADD_SUBJECT })).toBeDisabled();
    const subjects = within(within(services()).getByRole("table", { name: IepProgramFieldText.ACADEMIC }));
    expect(subjects.getAllByRole("row").slice(1).map((row) => within(row).getByRole("rowheader").textContent)).toEqual(["Matematika"]);

    await userEvent.click(subjects.getByRole("radio", { name: "Matematika: Accommodation" }));
    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.ADD_NON_ACADEMIC }));
    // The new row waits for its name, with the cursor in it.
    expect(screen.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();
    expect(document.activeElement?.id).toBe("program-non-academic-0");
    await userEvent.keyboard("Speech Therapy");
    expect(document.getElementById("program-non-academic-0-count")).toHaveTextContent("14/200");
    await userEvent.click(screen.getByRole("radio", { name: "Speech Therapy: Option" }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    const data = sent(fetch, "PUT").data;
    expect(data.subjects).toEqual([{ subject_id: "5d2c0000-0000-4000-8000-000000000011", subject: "Matematika", adaptation: "ACCOMMODATION" }]);
    expect(data.non_academic.items).toEqual([{ item: "Speech Therapy", adaptation: "OPTION" }]);
  });

  it("does not let the second number of a duration or a frequency be less than the first, in the services and in the schedule", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.SERVICES);
    const save = () => screen.getByRole("button", { name: IepProgramText.SAVE });

    await userEvent.type(document.getElementById("program-duration-from")!, "30");
    await userEvent.type(document.getElementById("program-duration-to")!, "20");
    expect(within(services()).getByText(IepProgramFieldText.RANGE_ERROR)).toBeInTheDocument();
    expect(save()).toBeDisabled();
    await userEvent.clear(document.getElementById("program-duration-to")!);
    await userEvent.type(document.getElementById("program-duration-to")!, "40");
    expect(within(services()).queryByText(IepProgramFieldText.RANGE_ERROR)).toBeNull();
    expect(save()).toBeEnabled();

    await userEvent.type(document.getElementById("program-frequency-from")!, "3");
    await userEvent.type(document.getElementById("program-frequency-to")!, "2");
    expect(within(services()).getByText(IepProgramFieldText.RANGE_ERROR)).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("writes strengths, needs, and impacts as separate free-text area lists, and saves only once every text is filled", async () => {
    const saved = iepProgram({ version: 2 });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.PERFORMANCE)]: [ok(saved)] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.PERFORMANCE);
    await userEvent.click(within(section(IepProgramSection.PERFORMANCE)).getByRole("button", { name: IepProgramText.ADD_STRENGTH }));
    await userEvent.click(within(section(IepProgramSection.PERFORMANCE)).getByRole("button", { name: IepProgramText.ADD_NEED }));
    await userEvent.click(within(section(IepProgramSection.PERFORMANCE)).getByRole("button", { name: IepProgramText.ADD_IMPACT }));
    const save = () => screen.getByRole("button", { name: IepProgramText.SAVE });

    expect(save()).toBeDisabled();
    await userEvent.type(document.getElementById("program-strength-area-0")!, "Area Literasi Mandiri");
    await userEvent.type(document.getElementById("program-strength-0")!, "Reads aloud");
    await userEvent.type(document.getElementById("program-need-area-0")!, "Area Regulasi Emosi");
    await userEvent.type(document.getElementById("program-need-0")!, "Longer texts");
    expect(save()).toBeDisabled();
    await userEvent.type(document.getElementById("program-impact-area-0")!, "Area Regulasi Emosi");
    await userEvent.type(document.getElementById("program-impact-0")!, "Slower in class");
    expect(save()).toBeEnabled();
    await userEvent.click(save());

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toMatchObject({
      data: { assessments: "", strengths: [{ area: "Area Literasi Mandiri", text: "Reads aloud" }], needs: [{ area: "Area Regulasi Emosi", text: "Longer texts" }], impacts: [{ area: "Area Regulasi Emosi", text: "Slower in class" }] },
    });
  });

  it("reads strengths, needs, and impact as three numbered lists of areas, as the document does", async () => {
    const content = { ...iepProgram().content, PERFORMANCE: { assessments: "Observation", strengths: [{ area: "Area Membaca", text: "Reads long texts" }], needs: [{ area: "Area Kognitif", text: "Loses focus" }], impacts: [{ area: "Area Kognitif", text: "Needs prompts" }] } };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const card = await show(IepProgramSection.PERFORMANCE);

    expect(within(within(card).getByRole("region", { name: IepProgramFieldText.STRENGTHS })).getByText("Reads long texts")).toBeInTheDocument();
    expect(within(within(card).getByRole("region", { name: IepProgramFieldText.NEEDS })).getByText("Loses focus")).toBeInTheDocument();
    expect(within(within(card).getByRole("region", { name: IepProgramFieldText.IMPACT })).getByText("Needs prompts")).toBeInTheDocument();
  });

  it("titles the assessments as the other lists, and says so when nothing was written", async () => {
    const content = { ...iepProgram().content, PERFORMANCE: { assessments: "", strengths: [], needs: [], impacts: [] } };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const card = await show(IepProgramSection.PERFORMANCE);

    const assessments = within(within(card).getByRole("region", { name: IepProgramFieldText.ASSESSMENTS }));
    expect(assessments.getByText(IepProgramFieldText.ASSESSMENTS)).toHaveClass("sub");
    expect(assessments.getByText(IepProgramText.NOTHING_YET)).toBeInTheDocument();
  });

  it("writes the assessments on one line, with a counter there and on every area", async () => {
    const content = { ...iepProgram().content, PERFORMANCE: { assessments: "Observation", strengths: [{ area: "Reading", text: "a" }], needs: [{ area: "Focus", text: "b" }], impacts: [{ area: "Focus", text: "c" }] } };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.PERFORMANCE);

    expect(screen.getByLabelText(IepProgramFieldText.ASSESSMENTS, { selector: "input" })).toHaveValue("Observation");
    expect(document.getElementById("program-assessments-count")).toHaveTextContent("11/300");
    expect(document.getElementById("program-strength-area-0-count")).toHaveTextContent("7/200");
    expect(document.getElementById("program-need-area-0-count")).toHaveTextContent("5/200");
    expect(document.getElementById("program-impact-area-0-count")).toHaveTextContent("5/200");
  });

  it("opens an older plan with long assessments of many lines, and saves it once shortened", async () => {
    const content = { ...iepProgram().content, PERFORMANCE: { assessments: `Observation\n${"a".repeat(400)}`, strengths: [], needs: [], impacts: [] } };
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.PERFORMANCE)]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.PERFORMANCE);

    const input = document.getElementById("program-assessments") as HTMLInputElement;
    const save = () => screen.getByRole("button", { name: IepProgramText.SAVE });
    expect(input).toHaveValue(`Observation ${"a".repeat(400)}`);
    expect(screen.getByText(IepProgramFieldText.LENGTH_ERROR)).toBeInTheDocument();
    expect(save()).toBeDisabled();

    await userEvent.clear(input);
    await userEvent.type(input, "Observation, Portfolio");
    expect(screen.queryByText(IepProgramFieldText.LENGTH_ERROR)).toBeNull();
    await userEvent.click(save());
    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toMatchObject({ data: { assessments: "Observation, Portfolio" } });
  });

  it("reads every row with the mark in its column, a row without a mark too", async () => {
    const content = iepProgram().content;
    content.SERVICES.subjects = [{ subject_id: null, subject: "Matematika", adaptation: "ACCOMMODATION" as never }, { subject_id: null, subject: "Physical Education", adaptation: null }];
    content.SERVICES.non_academic.items = [{ item: "Resting", adaptation: "OPTION" as never }];
    content.SERVICES.non_academic.duration = { from: 10, to: 30, unit: "MINUTES" as never };
    content.SERVICES.non_academic.frequency = { times_from: 2, times_to: 3, every: 1, per: "WEEK" as never };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.SERVICES);

    const subjects = within(within(services()).getByRole("table", { name: IepProgramFieldText.ACADEMIC }));
    expect(subjects.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual(["Matematika", "Physical Education"]);
    expect(subjects.getByLabelText("Accommodation")).toBeInTheDocument();
    expect(within(services()).getByText("10 to 30 minutes")).toBeInTheDocument();
    expect(within(services()).getByText("2 to 3 times per week")).toBeInTheDocument();
  });

  it("takes a duration and a frequency as numbers with a unit and sends them as numbers", async () => {
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SERVICES)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.SERVICES);
    const box = within(services());

    await userEvent.type(box.getByLabelText(IepProgramFieldText.FROM, { selector: "#program-duration-from" }), "10");
    await userEvent.type(box.getByLabelText(IepProgramFieldText.UP_TO, { selector: "#program-duration-to" }), "30");
    await userEvent.type(box.getByLabelText(IepProgramFieldText.TIMES, { selector: "#program-frequency-from" }), "2");
    await userEvent.type(box.getByLabelText(IepProgramFieldText.UP_TO, { selector: "#program-frequency-to" }), "3");
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data.non_academic).toMatchObject({ duration: { from: 10, to: 30, unit: "MINUTES" }, frequency: { times_from: 2, times_to: 3, every: 1, per: "WEEK" } });
  });

  it("keeps Save off while the second number is below the first", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await edit(IepProgramSection.SERVICES);
    const box = within(services());

    await userEvent.type(box.getByLabelText(IepProgramFieldText.FROM, { selector: "#program-duration-from" }), "30");
    await userEvent.type(box.getByLabelText(IepProgramFieldText.UP_TO, { selector: "#program-duration-to" }), "10");

    expect(screen.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();
  });

  const servicesOpen = async (change: (content: ReturnType<typeof iepProgram>["content"]) => void) => {
    const content = iepProgram().content;
    change(content);
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SERVICES)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await show(IepProgramSection.SERVICES);
    return fetch;
  };
  const tab = (name: string) => within(services()).getByRole("tab", { name: new RegExp(`^${name}`) });
  const panel = () => within(within(services()).getByRole("tabpanel"));

  it("reads the three kinds of accommodation under a tab each, with how many each holds", async () => {
    await servicesOpen((content) => (content.SERVICES.accommodations = { instructional: ["Chunking", "Written steps"], environment: ["Quiet corner"], assessment: [] }));

    expect(within(services()).getAllByRole("tab").map((item) => item.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Instructional 2", "Environment 1", "Assessment 0"]);
    expect(panel().getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Chunking", "Written steps"]);
    await userEvent.click(tab(IepProgramFieldText.ENVIRONMENT));
    expect(panel().getByText("Quiet corner")).toBeInTheDocument();
    await userEvent.click(tab(IepProgramFieldText.ASSESSMENT));
    expect(panel().getByText(IepProgramText.NOTHING_YET)).toBeInTheDocument();
    expect(panel().queryByRole("textbox")).toBeNull();
  });

  it("writes accommodations under each tab, keeps words not added yet, and saves all three together", async () => {
    const fetch = await servicesOpen((content) => (content.SERVICES.accommodations.instructional = ["Chunking"]));
    await edit(IepProgramSection.SERVICES);
    const input = () => panel().getByRole("textbox", { name: IepProgramText.ADD_ACCOMMODATION });
    const add = () => panel().getByRole("button", { name: IepProgramText.ADD });

    expect(panel().getByText(`1/30 ${IepProgramText.ITEMS_COUNT}`)).toBeInTheDocument();
    expect(add()).toBeDisabled();
    await userEvent.type(input(), "chunking");
    expect(panel().getByText(IepProgramFieldText.DUPLICATE_ERROR)).toBeInTheDocument();
    expect(add()).toBeDisabled();
    await userEvent.clear(input());
    await userEvent.type(input(), "Visual schedule");
    expect(document.getElementById("program-accommodation-instructional-new-count")).toHaveTextContent("15/200");

    await userEvent.click(tab(IepProgramFieldText.ENVIRONMENT));
    // Enter adds the line and does not save the section.
    await userEvent.type(input(), "Quiet corner{Enter}");
    expect(panel().getByText("Quiet corner")).toBeInTheDocument();
    expect(calls(fetch, "PUT")).toHaveLength(0);

    await userEvent.click(tab(IepProgramFieldText.INSTRUCTIONAL));
    expect(input()).toHaveValue("Visual schedule");
    await userEvent.click(add());
    await userEvent.click(panel().getByRole("button", { name: `${IepProgramText.REMOVE_ACCOMMODATION} 1` }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data.accommodations).toEqual({ instructional: ["Visual schedule"], environment: ["Quiet corner"], assessment: [] });
  });

  it("keeps the order of the subjects when one is marked, and takes one out with its button only", async () => {
    const fetch = await servicesOpen((content) => (content.SERVICES.subjects = ["Math", "Science", "English"].map((subject) => ({ subject_id: null, subject, adaptation: null }))));
    await edit(IepProgramSection.SERVICES);

    await userEvent.click(screen.getByRole("radio", { name: "Math: Modification" }));
    await userEvent.click(screen.getByRole("button", { name: `${IepProgramText.REMOVE_SUBJECT}: Science` }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data.subjects).toMatchObject([{ subject: "Math", adaptation: "MODIFICATION" }, { subject: "English", adaptation: null }]);
  });

  it("does not save the same non-academic service twice", async () => {
    await servicesOpen((content) => (content.SERVICES.non_academic.items = [{ item: "Resting", adaptation: null }]));
    await edit(IepProgramSection.SERVICES);

    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.ADD_NON_ACADEMIC }));
    await userEvent.keyboard("resting");

    expect(within(services()).getByText(IepProgramFieldText.DUPLICATE_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();
  });

  describe("with a semester that has no Plan IEP yet", () => {
    const first = programList().items[0]!;
    const list = (can_create = true) => programList({ items: [{ ...first, status: IepProgramStatus.APPROVED }], startable: [SECOND], can_create });
    const picker = () => screen.getByRole("button", { name: /^Semester Semester/ });
    const pick = async (name: RegExp) => {
      await userEvent.click(picker());
      await userEvent.click(screen.getByRole("option", { name }));
    };
    const at = (day: string) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(`${day}T03:00:00.000Z`));
    };
    const second = () => iepProgram({ id: "5d2c0000-0000-4000-8000-0000000000a2", semester: SECOND } as never);
    afterEach(() => vi.useRealTimers());

    it("opens on the semester that is running and starts that one", async () => {
      at("2026-12-31");
      const created = second();
      const after = programList({ items: [{ ...first, status: IepProgramStatus.APPROVED }, { ...first, id: created.id, semester: SECOND }] });
      const fetch = mockApi({ [LIST]: [ok(list()), ok(after)], [CATALOG_PATH]: [ok({ items: CATALOG })], [iepProgramPath(created.id)]: [ok(created)] });
      const original = fetch.getMockImplementation()!;
      fetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => (init?.method === "POST" ? Promise.resolve(new Response(JSON.stringify({ data: created }), { status: 201 })) : original(input)));
      render(ProgramPage);

      expect(await screen.findByText("No Plan IEP for Semester 2 Yet")).toBeInTheDocument();
      expect(screen.getByText("Not Started")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Start Semester 2" }));

      expect(await screen.findByText("1 of 9 · Student Identity")).toBeInTheDocument();
      expect(sent(fetch, "POST")).toEqual({ semester_id: SECOND.id });
      expect(picker()).toHaveTextContent("Semester 2");
    });

    it("moves between the semesters, and lets the next one be started before it begins", async () => {
      at("2026-11-23");
      mockApi({ [LIST]: [ok(list())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ status: IepProgramStatus.APPROVED }))] });
      render(ProgramPage);
      expect(await screen.findByText("1 of 9 · Student Identity")).toBeInTheDocument();
      expect(picker()).toHaveTextContent("Semester 1");

      await pick(/Semester 2: Not Started/);
      expect(await screen.findByRole("button", { name: "Start Semester 2" })).toBeInTheDocument();
      expect(screen.queryByText("1 of 9 · Student Identity")).toBeNull();

      await pick(/Semester 1: Approved/);
      expect(await screen.findByText("1 of 9 · Student Identity")).toBeInTheDocument();
    });

    it("tells who cannot write that it was not started, without a button", async () => {
      at("2026-12-31");
      as(MANAGER);
      mockApi({ [LIST]: [ok(list(false))], [CATALOG_PATH]: [ok({ items: CATALOG })] });
      render(ProgramPage);
      expect(await screen.findByText(IepProgramText.EMPTY_READER)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /^Start/ })).toBeNull();
    });

    it("keeps the semester while a section is being written", async () => {
      at("2026-11-23");
      mockApi({ [LIST]: [ok(list())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
      render(ProgramPage);
      await screen.findByText("1 of 9 · Student Identity");
      expect(picker()).toBeEnabled();
      await edit(IepProgramSection.IDENTITY);
      expect(picker()).toBeDisabled();
    });
  });

  it("has no list of semesters when there is only one", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByText("1 of 9 · Student Identity");
    expect(screen.queryByRole("button", { name: /^Semester Semester/ })).toBeNull();
  });
});
