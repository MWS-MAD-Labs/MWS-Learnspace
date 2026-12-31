import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramPath, iepProgramPdfPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { GuardianPrintText, IepPrintText, IepProgramFieldText, IepProgramText, IepDeliveryText } from "#lib/constants/copy.ts";
import { IepProgramStatus } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { SCHOOL_LETTERHEAD, SCHOOL_LOGO_PATH } from "#lib/constants/school.ts";
import { adaptationRows, scheduleLines } from "#lib/utils/iep-program-print.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { CATALOG, PROGRAM_ID, completeContent, iepProgram, programList } from "./iep-program-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep/students/x/plan-iep/view") } }));

const { default: PrintPage } = await import("../routes/(app)/iep/students/[id]/plan-iep/view/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const LIST = iepStudentProgramsPath(IEP_STUDENT_ID);
const open = (program = iepProgram({ content: completeContent() })) => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [LIST]: [ok(programList())], [iepCatalogPath()]: [ok({ items: CATALOG })], [iepProgramPath(PROGRAM_ID)]: [ok(program)] });
  render(PrintPage);
};

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("the IEP of the semester laid out for paper", () => {
  it("puts a mark in the column of each choice, and none where nothing was chosen", () => {
    expect(adaptationRows([{ name: "Matematika", adaptation: "ACCOMMODATION" as never }, { name: "Science", adaptation: null }])).toEqual([
      { name: "Matematika", modification: false, accommodation: true, option: false },
      { name: "Science", modification: false, accommodation: false, option: false },
    ]);
  });

  it("writes a scheduled service as lines in the order of the document, with no line for what was not set", () => {
    const lines = scheduleLines({ name: "One on one", days: ["MONDAY", "TUESDAY", "WEDNESDAY"] as never, modification: true, accommodation: false, duration: { from: 30, to: 40, unit: "MINUTES" as never }, frequency: "TIMETABLE" as never, location: "", focus: "Reading" });
    expect(lines).toEqual([
      { label: "Days", value: "Monday to Wednesday" },
      { label: "Modification", value: "As stated in Services" },
      { label: "Duration", value: "30 to 40 minutes" },
      { label: "Frequency", value: "As in the school timetable" },
      { label: "Focus of the Session", value: "Reading" },
    ]);
  });
});

describe("/iep/students/[id]/plan-iep/view", () => {
  it("holds the nine sections one after the other with their numbers, and the signatures at the end", async () => {
    open();

    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });
    const headings = within(document.querySelector(".document") as HTMLElement).getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["1Student Identity", "2IEP Team", "3Performance Areas", "4Services, Modifications and Accommodations", "5Annual Goals", "6Service Schedule", "7Measuring Progress", "8Partnership and Support at Home", "9Parent Consent"]);
    const signed = Array.from(document.querySelectorAll(".signatures th")).map((cell) => cell.textContent);
    expect(signed).toEqual([IepPrintText.PARENT, IepPrintText.COORDINATOR]);
  });

  it("reads the goals with their numbers, and a strategy as its title in bold with the words under it and no colon", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    expect(screen.getByText("Reads a page alone")).toBeInTheDocument();
    const title = screen.getByText("Read aloud");
    expect(title.tagName).toBe("STRONG");
    expect(title.nextElementSibling?.textContent).toBe("Reads aloud with the teacher");
    expect(title.parentElement?.textContent).toBe("Read aloudReads aloud with the teacher");
  });

  it("reads the strengths, the needs and the impact as three tables of areas, and the gender and the parents from Central", async () => {
    const content = completeContent();
    content.PERFORMANCE = { assessments: "Observation", strengths: [{ area: "Area Membaca", text: "Reads long texts" }], needs: [{ area: "Area Kognitif", text: "Loses focus" }], impacts: [{ area: "Area Kognitif", text: "Needs prompts" }] };
    open(iepProgram({ content }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    const table = (title: string) => screen.getAllByRole("table").find((item) => item.querySelector("thead th.title")?.textContent === title)!;
    expect(within(table(IepProgramFieldText.STRENGTHS)).getByRole("rowheader", { name: "Area Membaca" }).nextElementSibling?.textContent).toBe("Reads long texts");
    expect(within(table(IepProgramFieldText.NEEDS)).getByRole("rowheader", { name: "Area Kognitif" }).nextElementSibling?.textContent).toBe("Loses focus");
    expect(within(table(IepProgramFieldText.IMPACT)).getByRole("rowheader", { name: "Area Kognitif" }).nextElementSibling?.textContent).toBe("Needs prompts");
    expect(screen.getByRole("rowheader", { name: IepProgramFieldText.GENDER }).nextElementSibling?.textContent).toBe("Female");
    expect(screen.getByRole("rowheader", { name: IepProgramFieldText.PARENTS }).nextElementSibling?.textContent).toBe("Raden Soerjo (Father)");
  });

  it("names Academic, Non-academic and Accommodations, with every kind of accommodation written out", async () => {
    const content = completeContent();
    content.SERVICES.subjects = [{ subject_id: null, subject: "Math", adaptation: "MODIFICATION" as never }];
    content.SERVICES.non_academic = { duration: null, frequency: null, location: "", items: [{ item: "Resting", adaptation: null }] };
    content.SERVICES.accommodations = { instructional: ["Chunking"], environment: ["Quiet corner"], assessment: [] };
    open(iepProgram({ content }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    const table = (title: string) => within(screen.getByRole("columnheader", { name: title }).closest("table")!);
    expect(table(IepProgramFieldText.ACADEMIC).getByRole("rowheader", { name: "Math" })).toBeInTheDocument();
    expect(table(IepProgramFieldText.NON_ACADEMIC).getByRole("rowheader", { name: "Resting" })).toBeInTheDocument();
    expect(table(IepProgramFieldText.ACCOMMODATIONS).getAllByRole("row").slice(1).map((row) => row.textContent)).toEqual(["InstructionalChunking", "EnvironmentQuiet corner"]);
  });

  it("reads each scheduled service as a table under its name, the label of each line on the left", async () => {
    const content = completeContent();
    content.SCHEDULE.services = [{ name: "One on one", days: ["FRIDAY" as never], modification: true, accommodation: true, duration: null, frequency: null, location: "Resource room", focus: "Reading" }];
    open(iepProgram({ content }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    const block = within(screen.getByRole("columnheader", { name: "One on one" }).closest("table")!);
    expect(block.getAllByRole("rowheader").map((term) => term.textContent)).toEqual(["Days", "Modification", "Accommodation", "Location", "Focus of the Session"]);
  });

  it("reads Measuring Progress as a table with the title of each on the left, the other evidence in the row of the methods and its words on the right, a dash for the empty one", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    const table = within(screen.getByRole("rowheader", { name: IepProgramFieldText.METHODS }).closest("table")!);
    expect(table.getAllByRole("rowheader").map((cell) => cell.textContent)).toEqual([IepProgramFieldText.METHODS, IepProgramFieldText.COMMUNICATION]);
    expect(table.queryAllByRole("columnheader")).toEqual([]);
    expect(table.getAllByRole("row").map((row) => within(row).getByRole("cell").textContent!.trim())).toEqual([`${IepProgramFieldText.OTHER}Portfolio`, "-"]);
  });

  it("reads the home items with the heading as the label of the row", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    // The heading of an item is the label of its row.
    expect(screen.getByRole("rowheader", { name: "Focus" })).toBeInTheDocument();
  });

  const fact = (label: string) => screen.getByRole("rowheader", { name: label }).nextElementSibling?.textContent;

  it("opens with the title and a table of facts, as the report of the week does, and nothing is said twice", async () => {
    open(iepProgram({ content: completeContent(), status: IepProgramStatus.DRAFT }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    expect(fact(IepPrintText.STUDENT_NAME)).toBe("Alya Putri");
    expect(fact(IepProgramFieldText.NIS)).toBe("2600009");
    expect(fact(IepPrintText.STATUS)).toBe("Draft");
    expect(document.querySelector(".cover")).toBeNull();
    // The identity does not repeat the name and the NIS the table has.
    const identity = within(screen.getByRole("rowheader", { name: IepProgramFieldText.BIRTH_DATE }).closest("table")!);
    expect(identity.queryByText(IepProgramFieldText.NAME)).toBeNull();
    expect(identity.queryByText(IepProgramFieldText.NIS)).toBeNull();
  });

  it("says who approved it and when, for an approved one", async () => {
    open(iepProgram({ content: completeContent(), status: IepProgramStatus.APPROVED, approved_by: "koordinator@sekolah.test", approved_at: "2026-11-20T03:00:00.000Z" }));
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    expect(fact(IepPrintText.STATUS)).toBe("Approved");
    expect(fact(IepProgramText.APPROVED_BY)).toBe("koordinator@sekolah.test on 2026-11-20");
  });

  it("has beside the sheet what it is, Download PDF and Back, and the other semesters to move to", async () => {
    const other = { id: "99999999-9999-4999-8999-999999999999", semester: { id: "88888888-8888-4888-8888-888888888888", name: "Semester 1 2025/2026", start_date: "2025-07-01", end_date: "2025-12-19" }, status: IepProgramStatus.APPROVED, revision_requested: false, version: 1, updated_at: "2026-01-02T03:00:00.000Z" };
    const list = programList();
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [LIST]: [ok({ ...list, items: [...list.items, other] })], [iepCatalogPath()]: [ok({ items: CATALOG })], [iepProgramPath(PROGRAM_ID)]: [ok(iepProgram({ content: completeContent() }))] });
    render(PrintPage);

    const switcher = within(await screen.findByRole("region", { name: IepPrintText.SEMESTERS }));
    expect(switcher.getAllByRole("button").length).toBe(2);
    expect(switcher.getAllByRole("button").filter((button) => button.getAttribute("aria-current") === "true")).toHaveLength(1);
    await userEvent.click(switcher.getByRole("button", { name: /Semester 1 2025\/2026/ }));
    expect(vi.mocked((await import("$app/navigation")).goto)).toHaveBeenLastCalledWith(`/iep/plan-iep/${IEP_STUDENT_ID}/view?program=99999999-9999-4999-8999-999999999999`);
    expect(screen.getByRole("button", { name: GuardianPrintText.DOWNLOAD_PDF })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepPrintText.BACK_PROGRAM })).toBeInTheDocument();
  });

  it("has the learning expectations after the goals once there are words for them", async () => {
    const content = completeContent();
    content.GOALS.learning = [{ expectation: "Works more and more alone", strategies: ["Short written instructions"], assessments: ["Portfolio"] }];
    open(iepProgram({ content }));
    const header = await screen.findByRole("columnheader", { name: IepProgramFieldText.LEARNING });
    const table = within(header.closest("table")!);

    for (const words of ["Works more and more alone", "Short written instructions", "Portfolio"]) expect(table.getByText(words)).toBeInTheDocument();
    cleanup();
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });
    expect(screen.queryByRole("columnheader", { name: IepProgramFieldText.LEARNING })).toBeNull();
  });

  it("saves the IEP as a PDF from the server", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    await userEvent.click(screen.getByRole("button", { name: GuardianPrintText.DOWNLOAD_PDF }));

    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).getAttribute("href")).toBe(iepProgramPdfPath(PROGRAM_ID));
    click.mockRestore();
  });

  it("is the look the guardians have, with the note that nothing is marked as read and no toggle between two looks", async () => {
    open();
    await screen.findByRole("heading", { level: 1, name: IepPrintText.TITLE });

    expect(screen.getByText(IepDeliveryText.PREVIEW_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("carries the band of the school above and its note below, like the sheets of the reports", async () => {
    open();

    expect(await screen.findByText(SCHOOL_LETTERHEAD.NAME.toUpperCase())).toBeInTheDocument();
    expect(screen.getByRole("img", { name: SCHOOL_LETTERHEAD.NAME }).getAttribute("src")).toBe(SCHOOL_LOGO_PATH);
    expect(screen.getByText(IepPrintText.FOOTER_FAMILY, { exact: false })).toBeInTheDocument();
  });
});
