import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramCommandPath, iepProgramPath, iepProgramSectionPath, iepStudentProgramsPath, ApiPath } from "#lib/constants/api.ts";
import { IepPrintText, IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
import { IepProgramCommand, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { CATALOG, PROGRAM_ID, SEMESTER_ID, completeContent, iepProgram, programList, startedContent } from "./iep-program-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ProgramPage } = await import("../routes/(app)/iep/students/[id]/plan-iep/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const LIST = iepStudentProgramsPath(IEP_STUDENT_ID);
const CATALOG_PATH = iepCatalogPath();
const PROGRAM = iepProgramPath(PROGRAM_ID);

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

afterEach(() => {
  session.user = null;
  toast.clear();
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => as(WRITER));

describe("/iep/students/[id]/plan-iep", () => {
  it("offers the SE teacher to start the IEP when there is none, and tells a reader it was not started", async () => {
    mockApi({ [LIST]: [ok(programList({ items: [], can_create: true }))], [CATALOG_PATH]: [ok({ items: CATALOG })] });
    render(ProgramPage);
    expect(await screen.findByRole("button", { name: IepProgramText.START })).toBeInTheDocument();
    cleanup();

    as([Permission.USE, Permission.IEP_READ]);
    mockApi({ [LIST]: [ok(programList({ items: [], can_create: false }))], [CATALOG_PATH]: [ok({ items: CATALOG })] });
    render(ProgramPage);
    expect(await screen.findByText(IepProgramText.EMPTY_READER)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepProgramText.START })).toBeNull();
  });

  it("shows the nine sections in order, numbered one to nine, with the status and the semester", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);

    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    // The cards of the documents come before the sections, which are the ones that carry a number.
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.replace(/\s+/g, " ").trim()?.slice(0, 1)).filter((first) => /\d/.test(first ?? ""))).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(screen.getAllByText("Draft").length).toBeGreaterThan(0);
    // The parts of the line are items of their own, with no comma or hyphen between them.
    expect(screen.getAllByText("Semester 1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2026-07-01 to 2026-12-19").length).toBeGreaterThan(0);
  });

  it("edits a section with Save off until something changed, and sends it with the version", async () => {
    const saved = iepProgram({ version: 2, content: { ...iepProgram().content, IDENTITY: { need_basis: "IDENTIFIED" as never, placement: null } } });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.IDENTITY)]: [ok(saved)] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.EDIT }));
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

    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.EDIT }));
    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getAllByRole("radio")[1]!);
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.CANCEL }));

    expect(within(section(IepProgramSection.IDENTITY)).queryAllByRole("radio")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: IepProgramText.SAVE })).toBeNull();
    expect(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.EDIT })).toBeInTheDocument();
  });

  it("keeps Send to Coordinator off until every section but the consent is filled, and marks the sections still empty with a border", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.getByRole("button", { name: IepProgramText.SUBMIT })).toBeDisabled();
    expect(screen.getByRole("button", { name: IepProgramText.SUBMIT }).parentElement!.style.getPropertyValue("--n")).toBe("1");
    expect(screen.getByText(IepProgramText.INCOMPLETE_HINT)).toBeInTheDocument();
    const marked = (key: IepProgramSection) => document.getElementById(`program-${key}`)!.classList.contains("needed");
    expect([IepProgramSection.IDENTITY, IepProgramSection.TEAM, IepProgramSection.SCHEDULE, IepProgramSection.CONSENT].map(marked)).toEqual([true, false, true, false]);
    cleanup();

    const oneLeft = completeContent();
    oneLeft.SCHEDULE = { services: [] };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content: oneLeft }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.getByRole("button", { name: IepProgramText.SUBMIT })).toBeDisabled();
    expect([IepProgramSection.IDENTITY, IepProgramSection.SCHEDULE].map((key) => document.getElementById(`program-${key}`)!.classList.contains("needed"))).toEqual([false, true]);
    cleanup();

    const fetch = mockApi({
      [LIST]: [ok(programList())],
      [CATALOG_PATH]: [ok({ items: CATALOG })],
      [PROGRAM]: [ok(iepProgram({ content: completeContent() }))],
      [iepProgramCommandPath(PROGRAM_ID)]: [ok(iepProgram({ content: completeContent(), status: IepProgramStatus.IN_REVIEW, version: 2, can_write: false }))],
    });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SUBMIT }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ expected_version: 1, command: IepProgramCommand.SUBMIT });
    expect(await screen.findByText(IepProgramText.WAITING_HINT)).toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: IepProgramText.APPROVE })).toBeInTheDocument();
    // The two buttons share the width of the Sections card, in the header.
    const row = screen.getByRole("button", { name: IepProgramText.APPROVE }).parentElement!;
    expect(row.style.getPropertyValue("--n")).toBe("2");
    expect(row.closest("header")).not.toBeNull();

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
    expect(screen.queryByRole("button", { name: IepProgramText.EDIT })).toBeNull();
    cleanup();

    as(MANAGER);
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ status: IepProgramStatus.IN_REVIEW, can_write: false, can_manage: true, can_record_consent: true }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.getAllByRole("button", { name: IepProgramText.EDIT })).toHaveLength(1);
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
    const team = screen.getByRole("table");
    expect(within(team).getByText("Mahrukh Bashir")).toBeInTheDocument();
    expect(within(team).getByText(/Raden Soerjo/)).toBeInTheDocument();
    expect(within(team).getByText(IepProgramText.NOT_ASSIGNED)).toBeInTheDocument();

    // Editing the identity offers only what is written here: why the IEP and the placement.
    await userEvent.click(within(identity).getByRole("button", { name: IepProgramText.EDIT }));
    expect(within(identity).queryByLabelText(IepProgramFieldText.ADDRESS)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.PHONE)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.BIRTH_DATE)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.GENDER)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.PARENTS)).toBeNull();
  });

  it("lists the nine sections in an index that jumps to each, and marks the ones that hold something", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content: startedContent() }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    const links = within(screen.getByRole("navigation", { name: IepProgramText.INDEX })).getAllByRole("link");
    expect(links).toHaveLength(9);
    expect(links[0]).toHaveAttribute("href", "#program-IDENTITY");
    expect(links[4]).toHaveAttribute("href", "#program-GOALS");
    // The reason for the IEP and a goal are written; nothing else is.
    expect(links.map((link) => link.querySelector("svg") !== null)).toEqual([true, false, false, false, true, false, false, false, false]);
  });

  it("shows the bar with Save and Cancel only while a section is edited", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.queryByRole("region", { name: IepProgramText.EDITING })).toBeNull();

    await userEvent.click(within(section(IepProgramSection.IDENTITY)).getByRole("button", { name: IepProgramText.EDIT }));

    const bar = screen.getByRole("region", { name: IepProgramText.EDITING });
    expect(within(bar).getByRole("button", { name: IepProgramText.SAVE })).toBeInTheDocument();
    expect(within(bar).getByText(/Student Identity/)).toBeInTheDocument();
    // Another section cannot be edited at the same time.
    expect(screen.queryAllByRole("button", { name: IepProgramText.EDIT })).toHaveLength(0);
  });

  it("adds a goal with the dashed row at the end of the list and takes one out with its icon", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content: completeContent() }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(section(IepProgramSection.GOALS)).getByRole("button", { name: IepProgramText.EDIT }));
    const goals = section(IepProgramSection.GOALS);
    expect(within(goals).getAllByLabelText(IepProgramFieldText.LONG_GOAL, { selector: "textarea" })).toHaveLength(1);

    await userEvent.click(within(goals).getByRole("button", { name: `${IepProgramText.ADD} ${IepProgramFieldText.LONG_GOAL}` }));
    expect(within(goals).getAllByLabelText(IepProgramFieldText.LONG_GOAL, { selector: "textarea" })).toHaveLength(2);

    await userEvent.click(within(goals).getByRole("button", { name: `${IepProgramText.REMOVE} ${IepProgramFieldText.LONG_GOAL} 2` }));
    expect(within(goals).getAllByLabelText(IepProgramFieldText.LONG_GOAL, { selector: "textarea" })).toHaveLength(1);
  });

  it("takes every level of the goals away with the same icon at the right of its heading, and has no box in a box", async () => {
    const content = completeContent();
    content.GOALS.goals[0]!.short_goals[0]!.strategies = [{ title: "Read aloud", description: "Reads aloud with the teacher" }];
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(section(IepProgramSection.GOALS)).getByRole("button", { name: IepProgramText.EDIT }));
    const goals = within(section(IepProgramSection.GOALS));

    // One icon for the long term goal, one for the short term goal and one for its strategy; each beside the heading of its level.
    for (const [heading, icon] of [
      ["Long Term Goal 1", `${IepProgramText.REMOVE} Long Term Goal 1`],
      ["Short Term Goal 1.1", `${IepProgramText.REMOVE} Short Term Goal 1.1`],
      ["Strategy 1", `${IepProgramText.REMOVE} Strategy 1.1.1`],
    ] as const) {
      const header = goals.getByRole("heading", { name: heading }).parentElement!;
      expect(within(header).getByRole("button", { name: icon })).toBeInTheDocument();
    }
    await userEvent.click(goals.getByRole("button", { name: `${IepProgramText.REMOVE} Strategy 1.1.1` }));
    expect(goals.queryByLabelText(IepProgramFieldText.STRATEGY_TITLE)).toBeNull();
  });

  it("writes a scheduled service by its days, whether it follows the services, and a duration and frequency that may be the timetable's, and sends them", async () => {
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SCHEDULE)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(section(IepProgramSection.SCHEDULE)).getByRole("button", { name: IepProgramText.EDIT }));
    const schedule = within(section(IepProgramSection.SCHEDULE));

    await userEvent.click(schedule.getByRole("button", { name: IepProgramText.ADD_SERVICE }));
    await userEvent.type(schedule.getByLabelText(IepProgramFieldText.SERVICE), "One on one");
    // Pressed from the end of the week back, the days still come in the order of the week; pressing one again takes it off.
    for (const day of ["Friday", "Thursday", "Wednesday", "Tuesday", "Monday", "Sunday"]) await userEvent.click(schedule.getByRole("button", { name: day }));
    await userEvent.click(schedule.getByRole("button", { name: "Sunday" }));
    expect(schedule.getByText("Monday to Friday")).toBeInTheDocument();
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

    const service = within(screen.getByRole("article", { name: "Weekly reflection" }));
    expect(service.getAllByRole("term").map((term) => term.textContent)).toEqual([IepProgramFieldText.DAYS, IepProgramFieldText.MODIFICATION, IepProgramFieldText.DURATION, IepProgramFieldText.FREQUENCY, IepProgramFieldText.LOCATION]);
    expect(service.getByText("Every Friday")).toBeInTheDocument();
    expect(service.getByText("5 to 10 minutes")).toBeInTheDocument();
    expect(service.getByText(IepProgramFieldText.AS_TIMETABLE)).toBeInTheDocument();
  });

  it("writes the support at home as items with a heading and a text, reads them as bullets with the heading in bold, and takes one away with its icon", async () => {
    const content = iepProgram().content;
    content.HOME.items = [{ title: "Focus when doing a task", text: "Set one simple target at the start." }, { title: "", text: "Rest when tired." }];
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.HOME)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const home = () => screen.getByRole("region", { name: /Partnership and Support at Home/ });
    const bullets = within(home()).getAllByRole("listitem");
    // The heading is bold on a line of its own, the text under it; an item without a heading is only its text.
    const heading = within(bullets[0]!).getByText("Focus when doing a task");
    expect(heading.tagName).toBe("STRONG");
    expect(within(bullets[0]!).getByText("Set one simple target at the start.").tagName).toBe("P");
    expect(bullets[0]).not.toHaveTextContent("\u2013");
    expect(within(bullets[1]!).queryByRole("strong")).toBeNull();
    expect(bullets[1]).toHaveTextContent("Rest when tired.");

    await userEvent.click(within(home()).getByRole("button", { name: IepProgramText.EDIT }));
    expect(within(home()).getByText("2/20")).toBeInTheDocument();
    await userEvent.click(within(home()).getByRole("button", { name: `${IepProgramText.REMOVE_ITEM} 2` }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT").data).toEqual({ items: [{ title: "Focus when doing a task", text: "Set one simple target at the start." }] });
  });

  it("reads the team as a table nobody writes, with the semester's first day as the start of the IEP, and no note about where it comes from", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    const team = screen.getByRole("region", { name: /IEP Team/ });
    expect(within(team).queryByRole("button", { name: IepProgramText.EDIT })).toBeNull();
    expect(within(team).getByText("2026-07-01")).toBeInTheDocument();
    expect(screen.queryByText(/From Central/)).toBeNull();
  });

  it("lists every subject and non-academic item as a row with one mark to make, and sends only the rows marked", async () => {
    const saved = iepProgram({ version: 2 });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SERVICES)]: [ok(saved)] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.EDIT }));

    const subjects = within(within(services()).getByRole("table", { name: IepProgramFieldText.SUBJECT }));
    expect(subjects.getAllByRole("row").slice(1).map((row) => within(row).getByRole("rowheader").textContent)).toEqual(["Matematika", "Science"]);
    const items = within(within(services()).getByRole("table", { name: IepProgramFieldText.NON_ACADEMIC }));
    expect(items.getAllByRole("row").slice(1).map((row) => within(row).getByRole("rowheader").textContent)).toEqual(["Resting", "Motorik"]);
    expect(subjects.getAllByRole("radio")).toHaveLength(6);

    await userEvent.click(subjects.getByRole("radio", { name: "Matematika: Accommodation" }));
    await userEvent.click(items.getByRole("radio", { name: "Resting: Option" }));
    // A mark taken back is a row left out.
    await userEvent.click(items.getByRole("radio", { name: "Motorik: Modification" }));
    await userEvent.click(screen.getByRole("button", { name: `${IepProgramFieldText.CLEAR}: Motorik` }));
    await userEvent.click(screen.getByRole("button", { name: IepProgramText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    const data = sent(fetch, "PUT").data;
    // The subject goes with the id of the subject of Central.
    expect(data.subjects).toEqual([{ subject_id: expect.any(String), subject: "Matematika", adaptation: "ACCOMMODATION" }]);
    expect(data.non_academic.items).toEqual([{ item: "Resting", adaptation: "OPTION" }]);
  });

  it("does not let the second number of a duration or a frequency be less than the first, in the services and in the schedule", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.EDIT }));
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

  it("writes the strengths and the needs as two lists of areas, the impact with each need, and saves only once every text is filled", async () => {
    const saved = iepProgram({ version: 2 });
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.PERFORMANCE)]: [ok(saved)] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(section(IepProgramSection.PERFORMANCE)).getByRole("button", { name: IepProgramText.EDIT }));
    await userEvent.click(within(section(IepProgramSection.PERFORMANCE)).getByRole("button", { name: IepProgramText.ADD_STRENGTH }));
    await userEvent.click(within(section(IepProgramSection.PERFORMANCE)).getByRole("button", { name: IepProgramText.ADD_NEED }));
    const save = () => screen.getByRole("button", { name: IepProgramText.SAVE });

    expect(save()).toBeDisabled();
    await userEvent.type(document.getElementById("program-strength-0")!, "Reads aloud");
    await userEvent.type(document.getElementById("program-need-0")!, "Longer texts");
    expect(save()).toBeDisabled();
    await userEvent.type(document.getElementById("program-impact-0")!, "Slower in class");
    expect(save()).toBeEnabled();
    await userEvent.click(save());

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toMatchObject({
      data: { assessments: "", strengths: [{ area: "Area Membaca", text: "Reads aloud" }], needs: [{ area: "Area Membaca", text: "Longer texts", impact: "Slower in class" }] },
    });
  });

  it("reads the strengths, the needs and the impact as three numbered lists of areas, as the document does", async () => {
    const content = { ...iepProgram().content, PERFORMANCE: { assessments: "Observation", strengths: [{ area: "Area Membaca", text: "Reads long texts" }], needs: [{ area: "Area Kognitif", text: "Loses focus", impact: "Needs prompts" }] } };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const card = section(IepProgramSection.PERFORMANCE);

    expect(within(within(card).getByRole("region", { name: IepProgramFieldText.STRENGTHS })).getByText("Reads long texts")).toBeInTheDocument();
    expect(within(within(card).getByRole("region", { name: IepProgramFieldText.NEEDS })).getByText("Loses focus")).toBeInTheDocument();
    expect(within(within(card).getByRole("region", { name: IepProgramFieldText.IMPACT })).getByText("Needs prompts")).toBeInTheDocument();
  });

  it("reads only the rows that were marked, with the mark in its column", async () => {
    const content = iepProgram().content;
    content.SERVICES.subjects = [{ subject_id: null, subject: "Matematika", adaptation: "ACCOMMODATION" as never }];
    content.SERVICES.non_academic.items = [{ item: "Resting", adaptation: "OPTION" as never }];
    content.SERVICES.non_academic.duration = { from: 10, to: 30, unit: "MINUTES" as never };
    content.SERVICES.non_academic.frequency = { times_from: 2, times_to: 3, every: 1, per: "WEEK" as never };
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });

    const subjects = within(within(services()).getByRole("table", { name: IepProgramFieldText.SUBJECT }));
    expect(subjects.getAllByRole("row").slice(1)).toHaveLength(1);
    expect(subjects.getByRole("rowheader", { name: "Matematika" })).toBeInTheDocument();
    expect(subjects.queryByRole("rowheader", { name: "Science" })).toBeNull();
    expect(subjects.getByLabelText("Accommodation")).toBeInTheDocument();
    expect(within(services()).getByText("10 to 30 minutes")).toBeInTheDocument();
    expect(within(services()).getByText("2 to 3 times per week")).toBeInTheDocument();
  });

  it("takes a duration and a frequency as numbers with a unit and sends them as numbers", async () => {
    const fetch = mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())], [iepProgramSectionPath(PROGRAM_ID, IepProgramSection.SERVICES)]: [ok(iepProgram({ version: 2 }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.EDIT }));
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
    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.EDIT }));
    const box = within(services());

    await userEvent.type(box.getByLabelText(IepProgramFieldText.FROM, { selector: "#program-duration-from" }), "30");
    await userEvent.type(box.getByLabelText(IepProgramFieldText.UP_TO, { selector: "#program-duration-to" }), "10");

    expect(screen.getByRole("button", { name: IepProgramText.SAVE })).toBeDisabled();
  });

  it("shows the three kinds of accommodation in three columns, and as three framed lists with a count while edited", async () => {
    const content = iepProgram().content;
    content.SERVICES.accommodations.instructional = ["Chunking"];
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content }))] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    const columns = within(services()).getAllByRole("region").map((region) => region.getAttribute("aria-label"));
    expect(columns).toEqual([IepProgramFieldText.INSTRUCTIONAL, IepProgramFieldText.ENVIRONMENT, IepProgramFieldText.ASSESSMENT]);
    expect(within(within(services()).getByRole("region", { name: IepProgramFieldText.INSTRUCTIONAL })).getByText("Chunking")).toBeInTheDocument();

    await userEvent.click(within(services()).getByRole("button", { name: IepProgramText.EDIT }));

    const panel = within(within(services()).getByRole("group", { name: new RegExp(IepProgramFieldText.INSTRUCTIONAL) }));
    expect(panel.getAllByRole("checkbox")).toHaveLength(2);
    expect(within(services()).getByText("1 of 2")).toBeInTheDocument();
  });

  it("starts the IEP for the semester that holds today", async () => {
    const created = iepProgram();
    const fetch = mockApi({
      [LIST]: [ok(programList({ items: [], can_create: true })), ok(programList())],
      [CATALOG_PATH]: [ok({ items: CATALOG })],
      [ApiPath.ACADEMIC_YEARS]: [ok([{ id: "a1b10000-0000-4000-8000-000000000001", name: "2026/2027", start_date: "2026-07-01", end_date: null, is_active: true, semesters: [{ id: SEMESTER_ID, name: "Semester 1", position: 1, start_date: "2000-01-01", end_date: "2099-12-31", half_end_date: null }] }])],
      [LIST]: [ok(programList({ items: [], can_create: true })), ok(programList())],
      [PROGRAM]: [ok(created)],
    });
    // The create call has its own answer: 201 with the new IEP.
    const original = fetch.getMockImplementation()!;
    fetch.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => (init?.method === "POST" ? Promise.resolve(new Response(JSON.stringify({ data: created }), { status: 201 })) : original(input)));
    render(ProgramPage);

    await userEvent.click(await screen.findByRole("button", { name: IepProgramText.START }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ semester_id: SEMESTER_ID });
    expect(await screen.findByRole("heading", { name: IepProgramText.TITLE })).toBeInTheDocument();
  });
});
