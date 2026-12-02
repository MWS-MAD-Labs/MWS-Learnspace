import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classReportTextPath, classReportTextSubjectsPath, classReportTextsPath } from "#lib/constants/api.ts";
import { ReportTextField, ReportTextKind } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { suggestedLevel } from "#lib/utils/class-report.ts";
import { CLASS_TOKEN_GROUPS, classTextValues, resolveText } from "#lib/utils/class-report-texts.ts";
import { fillTokens, NarrativeToken } from "#lib/utils/iep-narrative-tokens.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));

const { default: TemplateInsert } = await import("#lib/components/class-report/TemplateInsert.svelte");
const { default: ClearTextButton } = await import("#lib/components/ui/ClearTextButton.svelte");
const { default: TextsPage } = await import("../routes/(app)/narrative-texts/report/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const item = (level: number, text: string, version = 1, field = "highlight", subject_id: string | null = null, kind = "MONTHLY") => ({ kind, field, level, subject_id, text, version });
const LIST = classReportTextsPath("MONTHLY");
const MID_LIST = classReportTextsPath("MID_SEMESTER");
const SUBJECTS = classReportTextSubjectsPath();
const MATH = "11111111-1111-4111-8111-111111111111";
const WRITER = [Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE];
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const card = (level: number) => within(screen.getByRole("heading", { name: new RegExp(`^Highlight: Level ${level}:`) }).closest("section")!);
const leveledProps = { kind: ReportTextKind.MONTHLY, field: ReportTextField.HIGHLIGHT, leveled: true };

afterEach(() => {
  toast.clear();
  cleanup();
  goto.mockReset();
  session.user = null;
  vi.restoreAllMocks();
});

describe("the level a student was marked at", () => {
  it("is the rounded mean of the levels, and none when nothing is marked", () => {
    expect(suggestedLevel({})).toBeNull();
    expect(suggestedLevel({ a: 3, b: 2 })).toBe(3);
    expect(suggestedLevel({ a: 1, b: 1, c: 2 })).toBe(1);
  });
});

describe("the page of the texts of the parts of the reports", () => {
  it("shows a card for each part and level with the saved text, saves a changed one with its version, and clears one", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    const fetchMock = mockApi({ [LIST]: [ok({ items: [item(2, "Is growing.", 3)] })], [SUBJECTS]: [ok({ items: [] })], [classReportTextPath("MONTHLY", "highlight", 2)]: [ok(item(2, "Is growing well.", 4))] });
    render(TextsPage);
    const second = await screen.findByLabelText("Text", { selector: "#level-text-input-highlight-2" });
    expect(second).toHaveValue("Is growing.");
    expect(card(1).getByRole("button", { name: "Clear" })).toBeDisabled();
    // Save is the one of the bar of the page, there only when something was changed.
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();

    await userEvent.clear(second);
    await userEvent.type(second, "Is growing well.");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const put = calls(fetchMock, "PUT")[0]!;
    expect(String(put[0])).toContain(classReportTextPath("MONTHLY", "highlight", 2));
    expect(JSON.parse(String((put[1] as RequestInit).body))).toEqual({ text: "Is growing well.", expected_version: 3 });
  });

  it("saves every card changed with the one Save of the bar, each with its own version", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    const fetchMock = mockApi({
      [LIST]: [ok({ items: [item(2, "Is growing.", 3), item(0, "Focus words.", 5, "focus")] }), ok({ items: [] })],
      [SUBJECTS]: [ok({ items: [] })],
      [classReportTextPath("MONTHLY", "highlight", 2)]: [ok(item(2, "Is growing well.", 4))],
      [classReportTextPath("MONTHLY", "focus", 0)]: [ok(item(0, "Focus words more.", 6, "focus"))],
    });
    render(TextsPage);
    const highlight = await screen.findByLabelText("Text", { selector: "#level-text-input-highlight-2" });

    await userEvent.type(highlight, " Well.");
    await userEvent.type(screen.getByLabelText("Text", { selector: "#level-text-input-focus-0" }), " More.");
    expect(screen.getByText("2 texts changed")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Save" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(calls(fetchMock, "PUT")).toHaveLength(2));
    expect(calls(fetchMock, "PUT").map(([, init]) => JSON.parse(String((init as RequestInit).body)).expected_version).sort()).toEqual([3, 5]);
  });

  it("asks before leaving words that were typed and not saved, and keeps them when the answer is no", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    mockApi({ [LIST]: [ok({ items: [] })], [SUBJECTS]: [ok({ items: [{ id: MATH, name: "Mathematics" }] })] });
    render(TextsPage);
    const focus = await screen.findByLabelText("Text", { selector: "#level-text-input-focus-0" });
    await userEvent.type(focus, "Typed.");

    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Mathematics" }));
    await vi.waitFor(() => expect(confirm.request?.title).toBe("Discard Changes?"));
    confirm.answer(false);

    await vi.waitFor(() => expect(screen.getByLabelText("Text", { selector: "#level-text-input-focus-0" })).toHaveValue("Typed."));
  });

  it("limits what is typed as the server does, and shows nothing to someone who does not write the reports", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    mockApi({ [LIST]: [ok({ items: [] })], [SUBJECTS]: [ok({ items: [] })] });
    render(TextsPage);
    expect(await screen.findByLabelText("Text", { selector: "#level-text-input-highlight-1" })).toHaveAttribute("maxlength", String(LIMITS.REPORT_LEVEL_TEXT_MAX));
    cleanup();

    session.user = { ...validMe(), permissions: [Permission.USE, Permission.REPORT_READ] };
    render(TextsPage);

    expect(screen.queryByRole("heading", { name: "Narrative Texts" })).toBeNull();
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
  });
});

describe("putting the text of a level into what is written of a student", () => {
  it("offers the levels with their words, picks the level the student was marked at, and hands the text over", async () => {
    mockApi({ [LIST]: [ok({ items: [item(1, "Is starting."), item(3, "Reached the goal.")] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { ...leveledProps, suggested: 3, oninsert });

    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));

    const preview = await screen.findByRole("region", { name: "What Will Be Written" });
    expect(preview).toHaveTextContent("Reached the goal.");
    expect(preview).toHaveTextContent("17/4000");
    expect(screen.getByRole("radio", { name: /Level 3.*Suggested/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Level 2/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Insert" }));
    expect(oninsert).toHaveBeenCalledWith("Reached the goal.");
  });
});

describe("a long text of a level", () => {
  it("is shown whole with the words of the student in it, and is not put in when it passes what the box holds", async () => {
    // Short as it is written, longer once the name of the student is put in.
    const long = "{nick_name}".repeat(300);
    mockApi({ [LIST]: [ok({ items: [item(3, "Hello {nick_name}."), item(1, long)] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { ...leveledProps, values: { [NarrativeToken.NICK_NAME]: "Indra" }, oninsert });

    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: /Level 3/ })).toBeEnabled());
    await userEvent.click(screen.getByRole("radio", { name: /Level 3/ }));
    expect(screen.getByRole("region", { name: "What Will Be Written" })).toHaveTextContent("Hello Indra.");

    cleanup();
    mockApi({ [LIST]: [ok({ items: [item(1, long)] })] });
    render(TemplateInsert, { ...leveledProps, values: { [NarrativeToken.NICK_NAME]: "a".repeat(20) }, oninsert });
    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));
    await vi.waitFor(() => expect(screen.getByRole("radio", { name: /Level 1/ })).toBeEnabled());
    await userEvent.click(screen.getByRole("radio", { name: /Level 1/ }));
    expect(screen.getByRole("alert")).toHaveTextContent(/longer than the box holds/);
    expect(screen.getByRole("button", { name: "Insert" })).toBeDisabled();
  });
});

describe("the words about the student in a text of a level", () => {
  const student = {
    student: { id: "s1", full_name: "Indra Santoso", nick_name: "Indra", gender: "MALE" },
    class_label: "Grade 1 Alpha",
    month: "2026-11",
    student_words: { nick_name: "Indra", homeroom_teachers: ["Bu Wali"], supporting_homeroom_teachers: [], subject_teachers: [{ subject: "Math", name: "Pak Math" }], principal: "Pak Kepala", se_head: null, guardians: [] },
  };

  it("are those of the IEP texts that a class report has, without the ones of the SE side", () => {
    const tokens = CLASS_TOKEN_GROUPS.flatMap((group) => group.tokens.map((item) => item.token));

    expect(tokens).toContain(NarrativeToken.STUDENT_NAME);
    expect(tokens).toContain(NarrativeToken.HOMEROOM);
    expect(tokens).not.toContain(NarrativeToken.SE_TEACHER);
    expect(tokens).not.toContain(NarrativeToken.SE_HEAD);
  });

  it("are the student, the class, the month and the teachers, put in when the text is used", () => {
    const values = classTextValues(student as never);

    expect(fillTokens("{nick_name} of {class} in {period}, taught by {subject_teacher:math}.", values)).toBe("Indra of Grade 1 Alpha in November 2026, taught by Pak Math.");
  });

  it("are put in when a text is inserted, and a word nobody knows stays as written", async () => {
    mockApi({ [LIST]: [ok({ items: [item(2, "{nick_name} is growing, {mother}.")] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { ...leveledProps, suggested: 2, values: classTextValues(student as never), oninsert });

    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));

    expect(oninsert).toHaveBeenCalledWith("Indra is growing, {mother}.");
  });

  it("shows only the first lines of a long text, with all of it as the hover words, and still inserts the whole text", async () => {
    const long = `${"A long sentence about the month. ".repeat(40)}The end.`;
    mockApi({ [LIST]: [ok({ items: [item(2, long)] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { ...leveledProps, suggested: 2, oninsert });

    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));

    const option = (await screen.findByRole("radio", { name: /Level 2/ })).closest("label")!;
    expect(option.querySelector(".text")).toHaveAttribute("title", long);
    expect(option.closest(".choices")).not.toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Insert" }));
    expect(oninsert).toHaveBeenCalledWith(long);
  });

  it("replaces what is written after asking, and goes in at once into an empty box", async () => {
    mockApi({ [LIST]: [ok({ items: [item(3, "Reached the goal.")] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { ...leveledProps, suggested: 3, current: "Is starting.", oninsert });
    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));

    await vi.waitFor(() => expect(confirm.request?.title).toBe("Replace What Is Written?"));
    expect(oninsert).not.toHaveBeenCalled();
    confirm.answer(true);
    await vi.waitFor(() => expect(oninsert).toHaveBeenCalledWith("Reached the goal."));
    cleanup();

    const again = vi.fn();
    render(TemplateInsert, { ...leveledProps, suggested: 3, current: "", oninsert: again });
    await userEvent.click(screen.getByRole("button", { name: /Insert From Narrative Texts/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));
    expect(again).toHaveBeenCalledWith("Reached the goal.");
  });

  it("empties the box with the trash button, after asking, and the button is not there while the box is empty", async () => {
    const onclear = vi.fn();
    const { rerender } = render(ClearTextButton, { current: "", onclear });
    expect(screen.queryByRole("button", { name: "Clear Text" })).toBeNull();

    await rerender({ current: "Written words.", onclear });
    await userEvent.click(screen.getByRole("button", { name: "Clear Text" }));
    await vi.waitFor(() => expect(confirm.request?.title).toBe("Clear This Text?"));
    confirm.answer(false);
    await Promise.resolve();
    expect(onclear).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Clear Text" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await vi.waitFor(() => expect(onclear).toHaveBeenCalledOnce());
  });

  it("have a menu on the page of the texts for each group of words", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    mockApi({ [LIST]: [ok({ items: [] })], [SUBJECTS]: [ok({ items: [] })] });
    render(TextsPage);

    expect((await screen.findAllByRole("button", { name: /Put in a word about the student: Student/ })).length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText("{teacher}")).toBeNull();
    expect(screen.getByText("{student_name}")).toBeInTheDocument();
  });
});

describe("the words for a part of a report, for a kind of report and a subject", () => {
  it("uses the words for the subject first, then the words for every subject, and has one text for a part with no level", async () => {
    mockApi({ [LIST]: [ok({ items: [item(0, "Closing for all.", 1, "focus"), item(0, "Math focus.", 1, "focus", MATH)] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { kind: ReportTextKind.MONTHLY, field: ReportTextField.FOCUS, subjectId: MATH, oninsert });

    await userEvent.click(screen.getByRole("button", { name: "Insert From Narrative Texts: Learning Focus" }));
    expect(await screen.findByText("Math focus.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Insert" }));

    expect(oninsert).toHaveBeenCalledWith("Math focus.");
    cleanup();

    mockApi({ [LIST]: [ok({ items: [item(0, "Text for all.", 1, "focus")] })] });
    const other = vi.fn();
    render(TemplateInsert, { kind: ReportTextKind.MONTHLY, field: ReportTextField.FOCUS, subjectId: "22222222-2222-4222-8222-222222222222", oninsert: other });
    await userEvent.click(screen.getByRole("button", { name: "Insert From Narrative Texts: Learning Focus" }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));
    expect(other).toHaveBeenCalledWith("Text for all.");
  });

  it("is asked for the kind of the report, and says Not written yet when the part has no words", async () => {
    mockApi({ [MID_LIST]: [ok({ items: [] })] });
    render(TemplateInsert, { kind: ReportTextKind.MID_SEMESTER, field: ReportTextField.ACCOMPLISHMENTS, oninsert: vi.fn() });

    await userEvent.click(screen.getByRole("button", { name: "Insert From Narrative Texts: Accomplishments" }));

    expect(await screen.findByText("Not written yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Insert" })).toBeDisabled();
  });

  it("is kept on the page for a kind and a subject: the parts are those of the kind, and a subject has only the parts about a subject", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    const fetchMock = mockApi({
      [LIST]: [ok({ items: [item(0, "Closing words.", 2, "closing")] })],
      [MID_LIST]: [ok({ items: [] })],
      [SUBJECTS]: [ok({ items: [{ id: MATH, name: "Mathematics" }] })],
      [classReportTextPath("MONTHLY", "highlight", 1, MATH)]: [ok(item(1, "Math start.", 1, "highlight", MATH))],
    });
    render(TextsPage);

    expect(await screen.findByRole("heading", { name: "Closing Line" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Goals for Next Month" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Mathematics" }));
    // Under a subject only the parts about a subject remain.
    expect(screen.queryByRole("heading", { name: "Closing Line" })).toBeNull();
    expect(screen.getByRole("heading", { name: /^Highlight: Level 1/ })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Text", { selector: "#level-text-input-highlight-1" }), "Math start.");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(String(calls(fetchMock, "PUT")[0]![0])).toContain(classReportTextPath("MONTHLY", "highlight", 1, MATH));

    expect(screen.getByRole("radio", { name: "Semester" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Mid Semester" }));
    expect(await screen.findByRole("heading", { name: "Accomplishments" })).toBeInTheDocument();
    expect(String(fetchMock.mock.calls.at(-1)![0])).toContain("kind=MID_SEMESTER");
  });
});

describe("the words for a subject in one grade", () => {
  const G1 = "6a000000-0000-4000-8000-000000000001";
  const G2 = "6a000000-0000-4000-8000-000000000002";
  const at = (words: string, subject: string | null, grade: string | null) => ({ ...item(0, words, 1, "focus", subject), grade_id: grade }) as never;

  it("is used in this order: the subject in the grade of the student, the subject in every grade, then every subject", () => {
    const items = [at("all subjects", null, null), at("math all grades", MATH, null), at("math grade 1", MATH, G1)];
    const words = (grade: string | null) => resolveText(items, ReportTextField.FOCUS, 0, MATH, grade)?.text;

    expect(words(G1)).toBe("math grade 1");
    expect(words(G2)).toBe("math all grades");
    expect(words(null)).toBe("math all grades");
    expect(resolveText(items, ReportTextField.FOCUS, 0, "other", G1)?.text).toBe("all subjects");
  });

  it("is inserted from the template of the grade of the student before the one of the subject", async () => {
    mockApi({ [LIST]: [ok({ items: [at("Math words.", MATH, null), at("Grade 1 math words.", MATH, G1)] })] });
    const oninsert = vi.fn();
    render(TemplateInsert, { kind: ReportTextKind.MONTHLY, field: ReportTextField.FOCUS, subjectId: MATH, gradeId: G1, oninsert });

    await userEvent.click(screen.getByRole("button", { name: "Insert From Narrative Texts: Learning Focus" }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));

    expect(oninsert).toHaveBeenCalledWith("Grade 1 math words.");
  });

  it("is kept on the page by a grade chosen after the subject, sent with the grade", async () => {
    session.user = { ...validMe(), permissions: WRITER };
    const fetchMock = mockApi({
      [LIST]: [ok({ items: [] })],
      [SUBJECTS]: [ok({ items: [{ id: MATH, name: "Mathematics", grades: [{ id: G1, name: "Grade 1" }, { id: G2, name: "Grade 2" }] }] })],
      [classReportTextPath("MONTHLY", "focus", 0, MATH, G1)]: [ok(at("Grade 1 focus.", MATH, G1))],
    });
    render(TextsPage);
    await screen.findByLabelText("Text", { selector: "#level-text-input-focus-0" });
    // The pick of the grade is there from the start, and off until a subject is chosen.
    expect(screen.getByRole("button", { name: /Grade/ })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Mathematics" }));
    await vi.waitFor(() => expect(screen.getByRole("button", { name: /Grade/ })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: /Grade/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Grade 1" }));
    await userEvent.type(screen.getByLabelText("Text", { selector: "#level-text-input-focus-0" }), "Grade 1 focus.");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await vi.waitFor(() => expect(calls(fetchMock, "PUT")).toHaveLength(1));
    expect(String(calls(fetchMock, "PUT")[0]![0])).toContain(`subject_id=${MATH}&grade_id=${G1}`);
  });
});
