import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramCommandPath, iepProgramPath, iepProgramSectionPath, iepStudentProgramsPath, ApiPath } from "#lib/constants/api.ts";
import { IepProgramFieldText, IepProgramText } from "#lib/constants/copy.ts";
import { IepProgramCommand, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { CATALOG, PROGRAM_ID, SEMESTER_ID, completeContent, iepProgram, programList } from "./iep-program-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ProgramPage } = await import("../routes/(app)/iep/students/[id]/program/+page.svelte");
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
const section = (key: IepProgramSection) => screen.getByRole("region", { name: new RegExp(key === IepProgramSection.IDENTITY ? "Student Identity" : key === IepProgramSection.CONSENT ? "Parent Consent" : "Annual Goals") });

afterEach(() => {
  session.user = null;
  toast.clear();
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => as(WRITER));

describe("/iep/students/[id]/program", () => {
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
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.replace(/\s+/g, " ").trim()?.slice(0, 1))).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getByText(/Semester 1, 2026-07-01 - 2026-12-19/)).toBeInTheDocument();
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

  it("keeps Send to Coordinator off until the reason and a long term goal with a short term goal are written, then sends", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram())] });
    render(ProgramPage);
    await screen.findByRole("heading", { name: IepProgramText.TITLE });
    expect(screen.getByRole("button", { name: IepProgramText.SUBMIT })).toBeDisabled();
    expect(screen.getByText(IepProgramText.INCOMPLETE_HINT)).toBeInTheDocument();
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
    const team = screen.getByRole("table");
    expect(within(team).getByText("Mahrukh Bashir")).toBeInTheDocument();
    expect(within(team).getByText(/Raden Soerjo/)).toBeInTheDocument();
    expect(within(team).getByText(IepProgramText.NOT_ASSIGNED)).toBeInTheDocument();

    // Editing the identity offers only what is written here: why the IEP and the placement.
    await userEvent.click(within(identity).getByRole("button", { name: IepProgramText.EDIT }));
    expect(within(identity).queryByLabelText(IepProgramFieldText.ADDRESS)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.PHONE)).toBeNull();
    expect(within(identity).queryByLabelText(IepProgramFieldText.BIRTH_DATE)).toBeNull();
  });

  it("lists the nine sections in an index that jumps to each, and marks the ones that hold something", async () => {
    mockApi({ [LIST]: [ok(programList())], [CATALOG_PATH]: [ok({ items: CATALOG })], [PROGRAM]: [ok(iepProgram({ content: completeContent() }))] });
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

    await userEvent.click(within(goals).getAllByRole("button", { name: IepProgramText.REMOVE }).at(-1)!);
    expect(within(goals).getAllByLabelText(IepProgramFieldText.LONG_GOAL, { selector: "textarea" })).toHaveLength(1);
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
