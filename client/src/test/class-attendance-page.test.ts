import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, classAttendanceCorrectionPath, classAttendanceHistoryPath, classAttendancePath } from "#lib/constants/api.ts";
import { ATTENDANCE_STATUS_LABEL, AttendanceCorrectionStatus, AttendanceStatus } from "#lib/constants/attendance.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { AttendanceText, ButtonLabel, ClassText, PaginationText, RecapText } from "#lib/constants/copy.ts";
import { DEFAULT_PAGE_SIZE } from "#lib/constants/ui.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { holidays } from "#lib/stores/holidays.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { CLASS_ID, YEAR_START, mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";
import { ANA_ID, SATURDAY, SCHOOL_DAY, ZED_ID, attendanceDay, record, recorded, zed } from "./attendance-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: AttendancePage } = await import("../routes/(app)/classes/[id]/attendance/+page.svelte");

const TODAY = "2026-11-02";
const DAY_PATH = classAttendancePath(CLASS_ID, SCHOOL_DAY);
const SAVE_PATH = classAttendancePath(CLASS_ID);
const CORRECTION_PATH = classAttendanceCorrectionPath(CLASS_ID);
const YEARS = { [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])] };
const correctionResponse = (proposed: AttendanceStatus) => ({
  id: "81a10000-0000-4000-8000-000000000001", status: AttendanceCorrectionStatus.PENDING,
  created_at: "2026-11-04T01:00:00.000Z", decided_at: null, decision_note: null, attendance_date: SCHOOL_DAY,
  class: { id: CLASS_ID, name: "Grade 1 Alpha" }, student: { id: ANA_ID, nis: "2400123", full_name: "Ana" },
  previous: { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" }, proposed: { status: proposed, minutes_late: null, notes: proposed === AttendanceStatus.PRESENT ? null : "Flu" },
  reason: "Reason", requested_by: { email: "teacher@millennia21.id", full_name: "Teacher" }, decided_by: null,
  can_cancel: true, can_decide: false, seen: true,
});

const openDay = (date = SCHOOL_DAY) => {
  pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/attendance?date=${date}`);
  return render(AttendancePage);
};
const statusGroup = (name: string) => screen.getByRole("group", { name: `${AttendanceText.STATUS_LABEL}: ${name}` });
const rowReady = (name: string) => screen.findByRole("group", { name: `${AttendanceText.STATUS_LABEL}: ${name}` });
const pick = (name: string, status: AttendanceStatus) => userEvent.click(within(statusGroup(name)).getByRole("button", { name: ATTENDANCE_STATUS_LABEL[status] }));
const expectPicked = (name: string, status: AttendanceStatus) =>
  expect(within(statusGroup(name)).getByRole("button", { name: ATTENDANCE_STATUS_LABEL[status] })).toHaveAttribute("aria-pressed", "true");
const button = (name: string) => screen.getByRole("button", { name });
const submitDay = async () => {
  await userEvent.click(button(AttendanceText.SUBMIT));
  confirm.answer(true);
};
const noteDialog = () => screen.getByRole("dialog", { name: AttendanceText.NOTE_TITLE });
const notesField = () => within(noteDialog()).getByRole("textbox", { name: AttendanceText.NOTES_LABEL });
const openDetails = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: ${name}` }));
  await userEvent.click(screen.getByRole("menuitem", { name: AttendanceText.DETAILS }));
  return screen.getByRole("dialog", { name: AttendanceText.DETAILS_TITLE });
};
const saveCalls = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
const sentBody = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(String((saveCalls(fetch)[0]![1] as RequestInit).body));
const correctionCalls = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.filter(([input, init]) => String(input) === CORRECTION_PATH && (init as RequestInit | undefined)?.method === "POST");
const correctionBody = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(String((correctionCalls(fetch)[0]![1] as RequestInit).body));

describe("attendance tab", () => {
  beforeEach(() => {
    goto.mockClear();
    // Someone who records and corrects has the day; the recap is behind the switch.
    session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.record", "learnspace.attendance.manage"] });
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    holidays.reset();
    session.user = null;
    toast.clear();
    confirm.answer(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("submitting", () => {
    it("starts everyone as Present, asks first with a count, sends them, and shows them locked afterwards", async () => {
      const fetch = mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay([record(), zed()])), ok(attendanceDay([recorded(AttendanceStatus.PRESENT), recorded(AttendanceStatus.PRESENT, { student: zed().student })], { version: "2-9" }))],
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "2-9", saved_count: 2 })],
      });
      openDay();

      await rowReady("Ana");
      expectPicked("Ana", AttendanceStatus.PRESENT);
      expectPicked("Zed", AttendanceStatus.PRESENT);
      await userEvent.click(button(AttendanceText.SUBMIT));

      expect(confirm.request).toMatchObject({ title: AttendanceText.SUBMIT_TITLE, message: expect.stringContaining("2 students (2 Present)") });
      expect(saveCalls(fetch)).toHaveLength(0);
      confirm.answer(true);

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch).records).toEqual([
        { student_id: ANA_ID, status: AttendanceStatus.PRESENT, notes: null },
        { student_id: ZED_ID, status: AttendanceStatus.PRESENT, notes: null },
      ]);
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(AttendanceText.SUBMITTED));
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      expect(screen.queryByRole("group", { name: new RegExp(AttendanceText.STATUS_LABEL) })).toBeNull();
      expect(screen.queryByRole("button", { name: AttendanceText.SUBMIT })).toBeNull();
    });

    it("sends the exceptions with their minutes and notes", async () => {
      const fetch = mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay([record(), zed()])), ok(attendanceDay([recorded(AttendanceStatus.PRESENT), recorded(AttendanceStatus.LATE, { student: zed().student, minutes_late: 15, notes: "Bus" })], { version: "2-9" }))],
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "2-9", saved_count: 2 })],
      });
      openDay();
      await rowReady("Ana");

      await pick("Zed", AttendanceStatus.LATE);
      await userEvent.type(within(noteDialog()).getByRole("spinbutton", { name: AttendanceText.MINUTES_LABEL }), "15");
      await userEvent.type(notesField(), "Bus");
      await userEvent.click(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE }));
      await userEvent.click(button(AttendanceText.SUBMIT));
      expect(confirm.request?.message).toContain("2 students (1 Present, 1 Late)");
      confirm.answer(true);

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch)).toEqual({
        date: SCHOOL_DAY,
        expected_version: "0",
        records: [
          { student_id: ANA_ID, status: AttendanceStatus.PRESENT, notes: null },
          { student_id: ZED_ID, status: AttendanceStatus.LATE, minutes_late: 15, notes: "Bus" },
        ],
      });
    });

    it("sends nothing when the question is answered no", async () => {
      const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");

      await userEvent.click(button(AttendanceText.SUBMIT));
      confirm.answer(false);
      await Promise.resolve();

      expect(saveCalls(fetch)).toHaveLength(0);
    });

    it("opens the note dialog by itself for Late, Sick and Excused only", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");

      await pick("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
      expect(screen.queryByRole("dialog", { name: AttendanceText.NOTE_TITLE })).toBeNull();
      expect(button(AttendanceText.SUBMIT)).not.toBeDisabled();

      for (const status of [AttendanceStatus.LATE, AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE]) {
        await pick("Ana", AttendanceStatus.PRESENT);
        await pick("Ana", status);
        expect(noteDialog()).toBeInTheDocument();
        await userEvent.type(notesField(), "Because");
        await userEvent.click(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE }));
      }
    });

    it.each([AttendanceStatus.LATE, AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE])("needs notes for %s before Done and Submit", async (status) => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");

      await pick("Ana", status);
      expect(within(noteDialog()).getByText(AttendanceText.NOTES_REQUIRED)).toBeInTheDocument();
      expect(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE })).toBeDisabled();

      await userEvent.type(notesField(), "Because");
      expect(within(noteDialog()).queryByText(AttendanceText.NOTES_REQUIRED)).toBeNull();
      await userEvent.click(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE }));
      expect(button(AttendanceText.SUBMIT)).not.toBeDisabled();
    });

    it("holds Submit and marks the row when the dialog was closed without details", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.SICK);

      screen.getByRole("dialog", { name: AttendanceText.NOTE_TITLE }).dispatchEvent(new Event("cancel", { cancelable: true }));
      await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: AttendanceText.NOTE_TITLE })).toBeNull());

      expect(button(AttendanceText.SUBMIT)).toBeDisabled();
      await userEvent.click(button(AttendanceText.ADD_DETAILS));
      expect(noteDialog()).toBeInTheDocument();
    });

    it("limits notes in the note dialog and counts them", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.SICK);

      await userEvent.type(notesField(), "Flu");

      expect(within(noteDialog()).getByText("3/500")).toBeInTheDocument();
      expect(notesField()).toHaveAttribute("maxlength", "500");
    });

    it("only asks for minutes on Late and blocks bad minutes", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.SICK);
      expect(within(noteDialog()).queryByRole("spinbutton")).toBeNull();
      await userEvent.type(notesField(), "Flu");
      await userEvent.click(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE }));

      await pick("Ana", AttendanceStatus.LATE);
      await userEvent.type(notesField(), "Bus");
      await userEvent.type(within(noteDialog()).getByRole("spinbutton"), "0");

      expect(within(noteDialog()).getByText(AttendanceText.MINUTES_RANGE)).toBeInTheDocument();
      expect(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE })).toBeDisabled();
    });

    it("shows the minutes in the row and a button for the note, and edits them again", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.LATE);
      await userEvent.type(within(noteDialog()).getByRole("spinbutton"), "15");
      await userEvent.type(notesField(), "A very long reason ".repeat(10));
      await userEvent.click(within(noteDialog()).getByRole("button", { name: AttendanceText.DONE }));

      expect(screen.getByText(`15 ${AttendanceText.MINUTES_UNIT}`)).toBeInTheDocument();
      expect(screen.queryByText(/A very long reason/)).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: `${AttendanceText.EDIT_NOTE}: Ana` }));
      expect(notesField()).toHaveValue("A very long reason ".repeat(10));
    });

    it("starts open students as Present and leaves the ones already recorded", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK), zed()]))] });
      openDay();

      await rowReady("Zed");

      expectPicked("Zed", AttendanceStatus.PRESENT);
      expect(screen.queryByRole("group", { name: `${AttendanceText.STATUS_LABEL}: Ana` })).toBeNull();
      expect(button(AttendanceText.SUBMIT)).not.toBeDisabled();
    });

    it("keeps the picks after reloading from a conflict", async () => {
      mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay()), ok(attendanceDay([record(), zed()], { version: "1-1" }))],
        [SAVE_PATH]: [{ status: 409, body: { errors: "x" } }],
      });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
      await submitDay();
      await userEvent.click(await screen.findByRole("button", { name: AttendanceText.RELOAD }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(AttendanceText.RELOADED_KEPT));
      expectPicked("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
    });

    it("keeps the picks and offers a reload when someone else saved first", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())], [SAVE_PATH]: [{ status: 409, body: { errors: "x" } }] });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
      await submitDay();

      expect(await screen.findByRole("button", { name: AttendanceText.RELOAD })).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(AttendanceText.CONFLICT);
      expectPicked("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
    });
  });

  describe("who has the tab", () => {
    it("sends someone with no part in the attendance to Students", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      session.user = validMe({ permissions: ["learnspace.use"] });
      openDay();
      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { replaceState: true }));
    });

    it("shows someone who only reads the recap, without the switch and without the day", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.read"] });
      openDay();

      expect(await screen.findByRole("button", { name: RecapText.EXPORT })).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: AttendanceText.VIEW_LEGEND })).not.toBeInTheDocument();
      expect(goto).not.toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { replaceState: true });
    });

    it("does not leave for someone who records, and offers the day and the recap", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.record"] });
      openDay();
      await rowReady("Ana");

      const views = screen.getByRole("group", { name: AttendanceText.VIEW_LEGEND });
      expect(within(views).getByRole("radio", { name: AttendanceText.VIEW_DAY })).toBeChecked();
      expect(within(views).getByRole("radio", { name: AttendanceText.VIEW_RECAP })).toBeInTheDocument();
      expect(goto).not.toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { replaceState: true });
    });
  });

  describe("many students", () => {
    const SIZE = Number(DEFAULT_PAGE_SIZE);
    const COUNT = SIZE + 3;
    const many = () =>
      Array.from({ length: COUNT }, (_, index) => {
        const name = `Student ${String(index).padStart(2, "0")}`;
        const id = `5d2c0000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`;
        return record({ student: { id, nis: null, full_name: name, nick_name: `Nick${index}` } });
      });

    it("sends every student on all pages as Present with one Submit", async () => {
      const fetch = mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay(many())), ok(attendanceDay(many().map((item) => recorded(AttendanceStatus.PRESENT, { student: item.student })), { version: "2-9" }))],
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "2-9", saved_count: COUNT })],
      });
      openDay();

      await rowReady("Student 00");
      await submitDay();

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch).records).toHaveLength(COUNT);
    });

    it("keeps the picks on another page when the page changes", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay(many()))] });
      openDay();

      await rowReady("Student 00");
      await pick("Student 00", AttendanceStatus.UNEXCUSED_ABSENCE);
      await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));
      await userEvent.click(screen.getByRole("button", { name: PaginationText.PREVIOUS }));

      expectPicked("Student 00", AttendanceStatus.UNEXCUSED_ABSENCE);
    });

    it("filters by name or nickname and keeps what was picked", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay(many()))] });
      openDay();

      await rowReady("Student 00");
      await pick("Student 00", AttendanceStatus.UNEXCUSED_ABSENCE);
      await userEvent.type(screen.getByRole("searchbox", { name: ClassText.SEARCH_LABEL }), "Nick2");

      expect(screen.getByText("Student 02")).toBeInTheDocument();
      expect(screen.queryByText("Student 00")).not.toBeInTheDocument();
      await userEvent.clear(screen.getByRole("searchbox", { name: ClassText.SEARCH_LABEL }));
      expectPicked("Student 00", AttendanceStatus.UNEXCUSED_ABSENCE);
    });

    it("says so when no student matches", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay(many()))] });
      openDay();

      await userEvent.type(await screen.findByRole("searchbox", { name: ClassText.SEARCH_LABEL }), "zzzz");

      expect(screen.getByText(ClassText.NO_MATCH)).toBeInTheDocument();
    });
  });

  describe("locked rows", () => {
    it("shows submitted notes in Details, with no separate History action", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK, { notes: "Flu" }), zed()]))] });
      openDay();

      await rowReady("Zed");
      expect(screen.queryByRole("group", { name: `${AttendanceText.STATUS_LABEL}: Ana` })).toBeNull();
      expect(screen.queryByText("Flu")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: `${AttendanceText.VIEW_NOTE}: Ana` }));
      expect(within(screen.getByRole("dialog", { name: AttendanceText.DETAILS_TITLE })).getByText("Flu")).toBeInTheDocument();
      await userEvent.click(within(screen.getByRole("dialog", { name: AttendanceText.DETAILS_TITLE })).getByRole("button", { name: AttendanceText.CLOSE }));
      await userEvent.click(screen.getByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: Ana` }));
      expect(screen.getByRole("menuitem", { name: AttendanceText.DETAILS })).toBeInTheDocument();
      expect(screen.queryByRole("menuitem", { name: AttendanceText.HISTORY })).toBeNull();
      expect(screen.queryByRole("menuitem", { name: AttendanceText.CORRECT })).toBeNull();
      await userEvent.click(screen.getByRole("menuitem", { name: AttendanceText.DETAILS }));
      expect(within(screen.getByRole("dialog", { name: AttendanceText.DETAILS_TITLE })).getByText("Flu")).toBeInTheDocument();
    });

    it("tell a teacher that the whole day is submitted", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.PRESENT), recorded(AttendanceStatus.PRESENT, { student: zed().student })]))] });
      openDay();

      expect(await screen.findByText(AttendanceText.PROGRESS_COMPLETE)).toBeInTheDocument();
      expect(screen.getByText("All 2 available students have been submitted.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: AttendanceText.SUBMIT })).toBeNull();
    });

    it("shows corrected state in Details", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK, { corrected: true, notes: "Flu" })]))] });
      openDay();

      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      const details = await openDetails("Ana");
      expect(within(details).getByText(AttendanceText.CORRECTED)).toBeInTheDocument();
    });

    it("are view only when nothing can be recorded", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([record({ can_edit: false }), zed({ can_edit: false })]))] });
      openDay();

      expect(await screen.findByText(AttendanceText.PROGRESS_INCOMPLETE)).toBeInTheDocument();
      expect(screen.getByText(/cannot record the remaining 2/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: AttendanceText.SUBMIT })).toBeNull();
    });
  });

  describe("corrections and history", () => {
    const submittedForManager = () => attendanceDay([recorded(AttendanceStatus.SICK, { can_edit: true, notes: "Flu" })], { version: "1-5" });

    it("lets a manager correct a submitted record, with a reason that is counted", async () => {
      const fetch = mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(submittedForManager()), ok(attendanceDay([recorded(AttendanceStatus.PRESENT, { can_edit: true, corrected: true })], { version: "1-6" }))],
        [CORRECTION_PATH]: [{ status: 201, body: { data: correctionResponse(AttendanceStatus.PRESENT) } }],
      });
      openDay();
      await userEvent.click(await screen.findByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: Ana` }));
      await userEvent.click(screen.getByRole("menuitem", { name: AttendanceText.CORRECT }));

      const dialog = screen.getByRole("dialog", { name: AttendanceText.CORRECT_TITLE });
      expect(within(dialog).getByRole("button", { name: AttendanceText.SAVE_CORRECTION })).toBeDisabled();
      await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(AttendanceText.STATUS_LABEL) }));
      await userEvent.click(screen.getByRole("option", { name: ATTENDANCE_STATUS_LABEL[AttendanceStatus.PRESENT] }));
      expect(within(dialog).getByRole("button", { name: AttendanceText.SAVE_CORRECTION })).toBeDisabled();

      await userEvent.type(within(dialog).getByRole("textbox", { name: AttendanceText.REASON_LABEL }), "Parent called");
      expect(within(dialog).getByText("13/300")).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole("button", { name: AttendanceText.SAVE_CORRECTION }));

      await vi.waitFor(() => expect(correctionCalls(fetch)).toHaveLength(1));
      expect(correctionBody(fetch)).toEqual({
        date: SCHOOL_DAY,
        reason: "Parent called",
        student_id: ANA_ID,
        status: AttendanceStatus.PRESENT,
        notes: "Flu",
      });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(AttendanceText.CORRECTION_REQUESTED));
      await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: AttendanceText.CORRECT_TITLE })).toBeNull());
    });

    it("needs a reason before the correction can be saved", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(submittedForManager())] });
      openDay();
      await userEvent.click(await screen.findByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: Ana` }));
      await userEvent.click(screen.getByRole("menuitem", { name: AttendanceText.CORRECT }));

      const dialog = screen.getByRole("dialog", { name: AttendanceText.CORRECT_TITLE });
      await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(AttendanceText.STATUS_LABEL) }));
      await userEvent.click(screen.getByRole("option", { name: ATTENDANCE_STATUS_LABEL[AttendanceStatus.EXCUSED_ABSENCE] }));
      const reason = within(dialog).getByRole("textbox", { name: AttendanceText.REASON_LABEL });
      await userEvent.type(reason, "x");
      await userEvent.clear(reason);

      expect(within(dialog).getByText(AttendanceText.REASON_REQUIRED)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: AttendanceText.SAVE_CORRECTION })).toBeDisabled();
    });

    it("closes the correction without saving", async () => {
      const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(submittedForManager())] });
      openDay();
      await userEvent.click(await screen.findByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: Ana` }));
      await userEvent.click(screen.getByRole("menuitem", { name: AttendanceText.CORRECT }));

      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: ButtonLabel.CANCEL }));

      expect(screen.queryByRole("dialog", { name: AttendanceText.CORRECT_TITLE })).toBeNull();
      expect(saveCalls(fetch)).toHaveLength(0);
    });

    const HISTORY_PATH = classAttendanceHistoryPath(CLASS_ID, SCHOOL_DAY, ANA_ID);
    const submit = { changed_at: "2026-10-30T01:00:00.000Z", changed_by: "teacher@millennia21.id", changed_by_name: null, previous: null, current: { status: AttendanceStatus.PRESENT, minutes_late: null, notes: null }, reason: null };
    const correction = { changed_at: "2026-10-30T03:00:00.000Z", changed_by: "admin@millennia21.id", changed_by_name: null, previous: submit.current, current: { status: AttendanceStatus.SICK, minutes_late: null, notes: "Flu" }, reason: "Parent called" };
    const withHistory = (canEdit: boolean, entries: unknown[] = [submit, correction]) =>
      mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK, { notes: "Flu", corrected: true, can_edit: canEdit })], { version: "1-5" }))],
        [HISTORY_PATH]: [ok(entries)],
        [CORRECTION_PATH]: [{ status: 201, body: { data: correctionResponse(AttendanceStatus.PRESENT) } }],
      });
    const entries = (dialog: HTMLElement) => within(within(dialog).getByRole("list")).getAllByRole("listitem");

    it("shows the history inside Details, newest first, with who, when and why", async () => {
      withHistory(false);
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);

      const dialog = await openDetails("Ana");
      await within(dialog).findByRole("list");

      const [newest, oldest] = entries(dialog);
      expect(newest).toHaveTextContent(AttendanceText.CORRECTED);
      expect(newest).toHaveTextContent("admin@millennia21.id");
      expect(newest).toHaveTextContent("30 Oct 2026, 10:00");
      expect(newest).toHaveTextContent("Present");
      expect(newest).toHaveTextContent("Sick");
      expect(newest).toHaveTextContent("Parent called");
      expect(oldest).toHaveTextContent(AttendanceText.SUBMITTED_LABEL);
      expect(oldest).toHaveTextContent("teacher@millennia21.id");
      expect(within(dialog).queryByRole("button", { name: AttendanceText.RESTORE })).toBeNull();
      await userEvent.click(within(dialog).getByRole("button", { name: AttendanceText.CLOSE }));
      expect(screen.queryByRole("dialog", { name: AttendanceText.DETAILS_TITLE })).toBeNull();
    });

    it("keeps a very long note inside its own scrolling box", async () => {
      const long = "N".repeat(LIMITS.ATTENDANCE_NOTES_MAX);
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK, { notes: long })]))], [HISTORY_PATH]: [ok([])] });
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);

      const dialog = await openDetails("Ana");

      const box = within(dialog).getByText(long);
      expect(box).toHaveClass("long-text");
      expect(box).toHaveAttribute("tabindex", "0");
    });

    it("offers Restore This Version on older entries to a manager, never on the newest", async () => {
      withHistory(true);
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);

      const dialog = await openDetails("Ana");
      await within(dialog).findByRole("list");

      const [newest, oldest] = entries(dialog);
      expect(within(newest!).queryByRole("button", { name: AttendanceText.RESTORE })).toBeNull();
      expect(within(oldest!).getByRole("button", { name: AttendanceText.RESTORE })).toBeInTheDocument();
    });

    it("restores an older version as a correction that still needs a reason", async () => {
      const fetch = withHistory(true);
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      const details = await openDetails("Ana");
      await within(details).findByRole("list");

      await userEvent.click(within(entries(details)[1]!).getByRole("button", { name: AttendanceText.RESTORE }));

      expect(screen.queryByRole("dialog", { name: AttendanceText.DETAILS_TITLE })).toBeNull();
      const dialog = screen.getByRole("dialog", { name: AttendanceText.CORRECT_TITLE });
      expect(within(dialog).getByRole("button", { name: new RegExp(AttendanceText.STATUS_LABEL) })).toHaveTextContent("Present");
      expect(within(dialog).getByRole("button", { name: AttendanceText.SAVE_CORRECTION })).toBeDisabled();
      await userEvent.type(within(dialog).getByRole("textbox", { name: AttendanceText.REASON_LABEL }), "Entered by mistake");
      await userEvent.click(within(dialog).getByRole("button", { name: AttendanceText.SAVE_CORRECTION }));

      await vi.waitFor(() => expect(correctionCalls(fetch)).toHaveLength(1));
      expect(correctionBody(fetch)).toEqual({
        date: SCHOOL_DAY,
        reason: "Entered by mistake",
        student_id: ANA_ID,
        status: AttendanceStatus.PRESENT,
        notes: null,
      });
    });

    it("restores the status, minutes and notes of the version picked", async () => {
      const late = { changed_at: "2026-10-30T02:00:00.000Z", changed_by: "admin@millennia21.id", changed_by_name: null, previous: submit.current, current: { status: AttendanceStatus.LATE, minutes_late: 10, notes: "Bus" }, reason: "Bus was late" };
      const sick = { ...correction, previous: late.current };
      withHistory(true, [submit, late, sick]);
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      const details = await openDetails("Ana");
      await within(details).findByRole("list");

      await userEvent.click(within(entries(details)[1]!).getByRole("button", { name: AttendanceText.RESTORE }));

      const dialog = screen.getByRole("dialog", { name: AttendanceText.CORRECT_TITLE });
      expect(within(dialog).getByRole("button", { name: new RegExp(AttendanceText.STATUS_LABEL) })).toHaveTextContent("Late");
      expect(within(dialog).getByRole("spinbutton", { name: AttendanceText.MINUTES_LABEL })).toHaveValue(10);
      expect(within(dialog).getByRole("textbox", { name: AttendanceText.NOTES_LABEL })).toHaveValue("Bus");
    });

    it("says so when the history can not be loaded", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK, { notes: "Flu" })]))], [HISTORY_PATH]: [{ status: 503 }] });
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);

      const dialog = await openDetails("Ana");

      expect(await within(dialog).findByText(AttendanceText.HISTORY_FAILED)).toBeInTheDocument();
    });

    it("offers no Details menu for a record that is not submitted yet, so no history is asked for", async () => {
      const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");

      expect(screen.queryByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: Ana` })).toBeNull();
      expect(fetch.mock.calls.some(([input]) => String(input).includes("/history"))).toBe(false);
    });

    it("drops a history that arrives after another student was opened", async () => {
      const ZED_HISTORY = classAttendanceHistoryPath(CLASS_ID, SCHOOL_DAY, ZED_ID);
      const pending = new Map<string, (response: Response) => void>();
      const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
      const day = attendanceDay([recorded(AttendanceStatus.SICK, { notes: "Flu" }), recorded(AttendanceStatus.PRESENT, { student: zed().student })]);
      vi.stubGlobal(
        "fetch",
        vi.fn((input: RequestInfo | URL) => {
          const url = String(input);
          if (url.endsWith(ApiPath.ACADEMIC_YEARS)) return Promise.resolve(json({ data: [validAcademicYear()] }));
          if (url.endsWith(DAY_PATH)) return Promise.resolve(json({ data: day }));
          return new Promise<Response>((resolve) => pending.set(url, resolve));
        }),
      );
      openDay();
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      await openDetails("Ana");
      await vi.waitFor(() => expect(pending.has(HISTORY_PATH)).toBe(true));
      await userEvent.click(within(screen.getByRole("dialog", { name: AttendanceText.DETAILS_TITLE })).getByRole("button", { name: AttendanceText.CLOSE }));
      const zedDialog = await openDetails("Zed");
      await vi.waitFor(() => expect(pending.has(ZED_HISTORY)).toBe(true));

      pending.get(HISTORY_PATH)!(json({ data: [submit] }));
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(within(zedDialog).queryByRole("list")).toBeNull();
      pending.get(ZED_HISTORY)!(json({ data: [{ ...submit, changed_by: "zed-teacher@millennia21.id" }] }));
      expect(await within(zedDialog).findByText(/zed-teacher@millennia21.id/)).toBeInTheDocument();
    });
  });

  it("asks the server for the day only once", async () => {
    const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
    openDay();
    await rowReady("Ana");
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(fetch.mock.calls.filter(([input]) => String(input) === DAY_PATH)).toHaveLength(1);
    expect(fetch.mock.calls.filter(([input]) => String(input) === ApiPath.ACADEMIC_YEARS)).toHaveLength(1);
  });

  describe("holidays", () => {
    // Thursday 29 October is a holiday; the day shown is Friday 30 October.
    const HOLIDAY_DAY = "2026-10-29";
    const holiday = () => holidays.set([holidayItem({ name: "Idul Fitri", start_date: HOLIDAY_DAY, end_date: HOLIDAY_DAY })]);

    it("skips a holiday with the arrows", async () => {
      holiday();
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([record()]))] });
      openDay();
      await rowReady("Ana");

      await userEvent.click(button(AttendanceText.PREVIOUS_DAY));

      expect(goto).toHaveBeenCalledWith(expect.stringContaining("date=2026-10-28"));
    });

    it("names the holiday when its day is opened from the address, and does not ask the server for it", async () => {
      holiday();
      const fetch = mockApi({ ...YEARS });
      openDay(HOLIDAY_DAY);

      expect(await screen.findByText(`${AttendanceText.HOLIDAY}: Idul Fitri`)).toBeInTheDocument();
      expect(fetch.mock.calls.some(([input]) => String(input).includes("/attendance?"))).toBe(false);
    });

    it("opens the school day before a holiday when no day is given", async () => {
      holidays.set([holidayItem({ start_date: TODAY, end_date: TODAY })]);
      const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([record()]))] });
      pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/attendance`);
      render(AttendancePage);

      await rowReady("Ana");

      expect(fetch.mock.calls.map(([input]) => String(input))).toContain(DAY_PATH);
    });

    it("still opens an ordinary day", async () => {
      holiday();
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([record()]))] });
      openDay();

      expect(await rowReady("Ana")).toBeInTheDocument();
    });
  });

  describe("dates", () => {
    it("stops the calendar at the first day of the academic year and at today", async () => {
      mockApi({ ...YEARS, [classAttendancePath(CLASS_ID, YEAR_START)]: [ok(attendanceDay([record()]))] });
      openDay(YEAR_START);

      const date = await screen.findByLabelText(AttendanceText.DATE_LABEL);
      await vi.waitFor(() => expect(date).toHaveAttribute("min", YEAR_START));
      expect(date).toHaveAttribute("max", TODAY);
      expect(button(AttendanceText.PREVIOUS_DAY)).toBeDisabled();
      expect(button(AttendanceText.NEXT_DAY)).not.toBeDisabled();
    });

    it("refuses a day before the academic year from the address, without asking the server for it", async () => {
      const fetch = mockApi({ ...YEARS });
      openDay("2002-01-07");

      expect(await screen.findByText(AttendanceText.BEFORE_YEAR)).toBeInTheDocument();
      expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([ApiPath.ACADEMIC_YEARS]);
    });

    it.each([
      ["a weekend", SATURDAY, AttendanceText.WEEKEND],
      ["a day in the future", "2026-11-03", AttendanceText.FUTURE_DATE],
      ["a badly formed date", "30-10-2026", AttendanceText.INVALID_DATE],
    ])("refuses %s from the address", async (_, date, message) => {
      mockApi({ ...YEARS });
      openDay(date);
      expect(await screen.findByText(message)).toBeInTheDocument();
    });

    it("says so when there is no active academic year", async () => {
      mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ is_active: false })])] });
      openDay();
      expect(await screen.findByText(AttendanceText.NO_ACTIVE_YEAR)).toBeInTheDocument();
    });

    it("asks before leaving a day with picks that are not submitted", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await rowReady("Ana");
      await pick("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);

      await userEvent.click(button(AttendanceText.PREVIOUS_DAY));
      expect(confirm.request?.title).toBe(AttendanceText.DISCARD_TITLE);
      confirm.answer(false);
      await Promise.resolve();
      expect(goto).not.toHaveBeenCalled();

      await userEvent.click(button(AttendanceText.PREVIOUS_DAY));
      confirm.answer(true);
      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/attendance?date=2026-10-29`));
    });

    it("moves to another day straight away when nothing was picked", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();

      await userEvent.click(await screen.findByRole("button", { name: AttendanceText.PREVIOUS_DAY }));

      expect(confirm.request).toBeNull();
      expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}/attendance?date=2026-10-29`);
    });
  });
});
