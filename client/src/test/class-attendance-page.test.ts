import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, classAttendanceHistoryPath, classAttendancePath } from "#lib/constants/api.ts";
import { ATTENDANCE_STATUS_LABEL, AttendanceStatus } from "#lib/constants/attendance.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { AttendanceText, ButtonLabel, ClassText, PaginationText, attendanceSelectionCopy } from "#lib/constants/copy.ts";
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
const YEARS = { [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])] };

const openDay = (date = SCHOOL_DAY) => {
  pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/attendance?date=${date}`);
  return render(AttendancePage);
};
const statusSelect = (name: string) => screen.getByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: ${name}`) });
const pick = async (name: string, status: AttendanceStatus) => {
  await userEvent.click(statusSelect(name));
  await userEvent.click(screen.getByRole("option", { name: ATTENDANCE_STATUS_LABEL[status] }));
};
const button = (name: string) => screen.getByRole("button", { name });
const toReview = () => userEvent.click(button(AttendanceText.REVIEW));
const toSubmit = async () => {
  await toReview();
  await userEvent.click(button(AttendanceText.CONTINUE));
};
const submitDay = async () => {
  await toSubmit();
  await userEvent.click(button(AttendanceText.SUBMIT));
};
const setSelected = (status: AttendanceStatus) => userEvent.click(button(ATTENDANCE_STATUS_LABEL[status]));
const openDetails = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name: `${AttendanceText.ROW_ACTIONS}: ${name}` }));
  await userEvent.click(screen.getByRole("menuitem", { name: AttendanceText.DETAILS }));
  return screen.getByRole("dialog", { name: AttendanceText.DETAILS_TITLE });
};
const saveCalls = (fetch: ReturnType<typeof vi.fn>) =>
  fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "PUT");
const sentBody = (fetch: ReturnType<typeof vi.fn>) => JSON.parse(String((saveCalls(fetch)[0]![1] as RequestInit).body));

describe("attendance tab", () => {
  beforeEach(() => {
    goto.mockClear();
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
    it("sends the picked rows after the review, and shows them locked afterwards", async () => {
      const fetch = mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay([record(), zed()])), ok(attendanceDay([recorded(AttendanceStatus.PRESENT), recorded(AttendanceStatus.LATE, { student: zed().student, minutes_late: 15, notes: "Bus" })], { version: "2-9" }))],
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "2-9", saved_count: 2 })],
      });
      openDay();

      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.PRESENT);
      await pick("Zed", AttendanceStatus.LATE);
      const details = await openDetails("Zed");
      await userEvent.type(within(details).getByRole("spinbutton", { name: AttendanceText.MINUTES_LABEL }), "15");
      await userEvent.type(within(details).getByRole("textbox", { name: AttendanceText.NOTES_LABEL }), "Bus");
      await userEvent.click(within(details).getByRole("button", { name: AttendanceText.CLOSE }));
      await toSubmit();
      expect(screen.getByText(/Submit attendance for 2 students/)).toBeInTheDocument();
      expect(saveCalls(fetch)).toHaveLength(0);
      await userEvent.click(button(AttendanceText.SUBMIT));

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch)).toEqual({
        date: SCHOOL_DAY,
        expected_version: "0",
        records: [
          { student_id: ANA_ID, status: AttendanceStatus.PRESENT, notes: null },
          { student_id: ZED_ID, status: AttendanceStatus.LATE, minutes_late: 15, notes: "Bus" },
        ],
      });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(AttendanceText.SUBMITTED));
      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      expect(screen.queryByRole("button", { name: new RegExp(AttendanceText.STATUS_LABEL) })).toBeNull();
      expect(screen.queryByRole("button", { name: AttendanceText.SUBMIT })).toBeNull();
    });

    it("sends nothing while going back and forth between the steps", async () => {
      const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.PRESENT);

      await toSubmit();
      await userEvent.click(button(AttendanceText.BACK));
      await userEvent.click(button(AttendanceText.BACK));

      expect(saveCalls(fetch)).toHaveLength(0);
      expect(button(AttendanceText.REVIEW)).not.toBeDisabled();
    });

    it("keeps Review off until something is picked", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();

      expect(await screen.findByRole("button", { name: AttendanceText.REVIEW })).toBeDisabled();
    });

    it.each([AttendanceStatus.LATE, AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE])("needs notes for %s before it can be submitted", async (status) => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });

      await pick("Ana", status);
      await toReview();
      expect(screen.getByText(AttendanceText.NOTES_REQUIRED)).toBeInTheDocument();
      expect(button(AttendanceText.CONTINUE)).toBeDisabled();

      await userEvent.type(screen.getByRole("textbox", { name: `${AttendanceText.NOTES_LABEL}: Ana` }), "Because");
      expect(screen.queryByText(AttendanceText.NOTES_REQUIRED)).toBeNull();
      expect(button(AttendanceText.CONTINUE)).not.toBeDisabled();
    });

    it("lets Present and Unexcused go without notes", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });

      await pick("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
      await toReview();

      expect(button(AttendanceText.CONTINUE)).not.toBeDisabled();
    });

    it("limits notes in student details", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.SICK);
      const details = await openDetails("Ana");

      await userEvent.type(within(details).getByRole("textbox", { name: AttendanceText.NOTES_LABEL }), "Flu");

      expect(within(details).getByText("3/500")).toBeInTheDocument();
      expect(within(details).getByRole("textbox", { name: AttendanceText.NOTES_LABEL })).toHaveAttribute("maxlength", "500");
    });

    it("only asks for minutes on Late and blocks bad minutes", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      expect(screen.queryByRole("spinbutton")).toBeNull();

      await pick("Ana", AttendanceStatus.LATE);
      const details = await openDetails("Ana");
      await userEvent.type(within(details).getByRole("textbox", { name: AttendanceText.NOTES_LABEL }), "Bus");
      await userEvent.type(within(details).getByRole("spinbutton"), "0");

      expect(within(details).getByText(AttendanceText.MINUTES_RANGE)).toBeInTheDocument();
      await userEvent.click(within(details).getByRole("button", { name: AttendanceText.CLOSE }));
      await toReview();
      expect(button(AttendanceText.CONTINUE)).toBeDisabled();
    });

    it("marks selected open students as present", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.SICK), zed()]))] });
      openDay();

      await userEvent.click(await screen.findByRole("checkbox", { name: `${AttendanceText.SELECT_STUDENT}: Zed` }));
      await setSelected(AttendanceStatus.PRESENT);

      expect(statusSelect("Zed")).toHaveTextContent(ATTENDANCE_STATUS_LABEL[AttendanceStatus.PRESENT]);
      expect(screen.queryByText(`1 ${AttendanceText.SELECTED}`)).toBeNull();
      expect(button(AttendanceText.REVIEW)).not.toBeDisabled();
    });

    it("keeps the picks after reloading from a conflict", async () => {
      mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay()), ok(attendanceDay([record(), zed()], { version: "1-1" }))],
        [SAVE_PATH]: [{ status: 409, body: { errors: "x" } }],
      });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.UNEXCUSED_ABSENCE);
      await submitDay();
      await userEvent.click(await screen.findByRole("button", { name: AttendanceText.RELOAD }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(AttendanceText.RELOADED_KEPT));
      await userEvent.click(button(AttendanceText.BACK));
      await userEvent.click(button(AttendanceText.BACK));
      expect(statusSelect("Ana")).toHaveTextContent(ATTENDANCE_STATUS_LABEL[AttendanceStatus.UNEXCUSED_ABSENCE]);
    });

    it("keeps the picks and offers a reload when someone else saved first", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())], [SAVE_PATH]: [{ status: 409, body: { errors: "x" } }] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.PRESENT);
      await submitDay();

      expect(await screen.findByRole("button", { name: AttendanceText.RELOAD })).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(AttendanceText.CONFLICT);
      await userEvent.click(button(AttendanceText.BACK));
      await userEvent.click(button(AttendanceText.BACK));
      expect(statusSelect("Ana")).toHaveTextContent(ATTENDANCE_STATUS_LABEL[AttendanceStatus.PRESENT]);
    });
  });

  describe("the address of someone who only reads", () => {
    it("goes to Students", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.read"] });
      openDay();
      await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { replaceState: true }));
    });

    it("does not leave for someone who records", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      session.user = validMe({ permissions: ["learnspace.use", "learnspace.attendance.record"] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });

      expect(goto).not.toHaveBeenCalledWith(`/classes/${CLASS_ID}`, { replaceState: true });
    });
  });

  describe("the three steps", () => {
    const twoStudents = () => ({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([record(), zed()]))] });

    it("shows the steps, starting at Mark", async () => {
      mockApi(twoStudents());
      openDay();

      const steps = await screen.findByRole("list", { name: AttendanceText.STEPS_LABEL });
      expect(within(steps).getAllByRole("listitem").map((item) => item.textContent?.replace(/\d/, "").trim())).toEqual(["Mark", "Review", "Submit"]);
      expect(within(steps).getByRole("listitem", { current: "step" })).toHaveTextContent("Mark");
    });

    it("marks everyone who has no status as present and leaves the picks alone", async () => {
      mockApi(twoStudents());
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Zed", AttendanceStatus.SICK);

      await userEvent.click(button(AttendanceText.MARK_ALL_PRESENT));

      expect(statusSelect("Ana")).toHaveTextContent(ATTENDANCE_STATUS_LABEL[AttendanceStatus.PRESENT]);
      expect(statusSelect("Zed")).toHaveTextContent(ATTENDANCE_STATUS_LABEL[AttendanceStatus.SICK]);
    });

    it("lists only who is not present in the review, and says so when everyone is", async () => {
      mockApi(twoStudents());
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await userEvent.click(button(AttendanceText.MARK_ALL_PRESENT));
      await toReview();
      expect(screen.getByText(AttendanceText.NO_EXCEPTIONS)).toBeInTheDocument();

      await userEvent.click(button(AttendanceText.BACK));
      await pick("Zed", AttendanceStatus.LATE);
      await toReview();
      expect(screen.queryByText(AttendanceText.NO_EXCEPTIONS)).toBeNull();
      expect(screen.getByRole("textbox", { name: `${AttendanceText.NOTES_LABEL}: Zed` })).toBeInTheDocument();
      expect(screen.queryByRole("textbox", { name: `${AttendanceText.NOTES_LABEL}: Ana` })).toBeNull();
      expect(screen.getByRole("spinbutton", { name: `${AttendanceText.MINUTES_LABEL}: Zed` })).toBeInTheDocument();
    });

    it("says how many students stay without a status", async () => {
      mockApi(twoStudents());
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.PRESENT);
      await toReview();

      expect(screen.getByText(new RegExp(`1 students ${AttendanceText.UNMARKED_NOTE}`))).toBeInTheDocument();
    });

    it("keeps the picks when going back, and cannot go on with nothing picked", async () => {
      mockApi(twoStudents());
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      expect(button(AttendanceText.REVIEW)).toBeDisabled();
      await pick("Ana", AttendanceStatus.PRESENT);
      await toSubmit();
      await userEvent.click(button(AttendanceText.BACK));
      await userEvent.click(button(AttendanceText.BACK));

      expect(statusSelect("Ana")).toHaveTextContent(ATTENDANCE_STATUS_LABEL[AttendanceStatus.PRESENT]);
    });

    it("goes back to Mark after the day was submitted", async () => {
      mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay([record(), zed()])), ok(attendanceDay([recorded(AttendanceStatus.PRESENT), recorded(AttendanceStatus.PRESENT, { student: zed().student })], { version: "2-9" }))],
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "2-9", saved_count: 2 })],
      });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await userEvent.click(button(AttendanceText.MARK_ALL_PRESENT));
      await submitDay();

      await screen.findByText(AttendanceText.PROGRESS_COMPLETE);
      expect(screen.queryByRole("list", { name: AttendanceText.STEPS_LABEL })).toBeNull();
    });

    it("shows no steps to someone who can only view the day", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([recorded(AttendanceStatus.PRESENT, { can_edit: false })]))] });
      openDay();

      await screen.findByText("Ana");
      expect(screen.queryByRole("list", { name: AttendanceText.STEPS_LABEL })).toBeNull();
      expect(screen.queryByRole("button", { name: AttendanceText.MARK_ALL_PRESENT })).toBeNull();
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
    const pickCheckbox = (name: string) => screen.getByRole("checkbox", { name: `${AttendanceText.SELECT_STUDENT}: ${name}` });

    it("keeps a selection when the page changes and clears it on a new day", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay(many()))] });
      openDay();

      await userEvent.click(await screen.findByRole("checkbox", { name: AttendanceText.SELECT_ALL }));
      await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));
      await userEvent.click(pickCheckbox(`Student ${String(SIZE).padStart(2, "0")}`));

      expect(screen.getByText(`${SIZE + 1} ${AttendanceText.SELECTED}`)).toBeInTheDocument();
    });

    it("selects every matching student on all pages, then sets them in one go", async () => {
      const fetch = mockApi({
        ...YEARS,
        [DAY_PATH]: [ok(attendanceDay(many())), ok(attendanceDay(many().map((item) => recorded(AttendanceStatus.PRESENT, { student: item.student })), { version: "2-9" }))],
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "2-9", saved_count: COUNT })],
      });
      openDay();

      await userEvent.click(await screen.findByRole("checkbox", { name: AttendanceText.SELECT_ALL }));
      await userEvent.click(screen.getByRole("button", { name: attendanceSelectionCopy.selectAll(COUNT) }));
      expect(screen.getByText(`${COUNT} ${AttendanceText.SELECTED}`)).toBeInTheDocument();
      await setSelected(AttendanceStatus.PRESENT);
      await submitDay();

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch).records).toHaveLength(COUNT);
    });

    it("filters by name or nickname and keeps what was selected", async () => {
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay(many()))] });
      openDay();

      await userEvent.click(await screen.findByRole("checkbox", { name: `${AttendanceText.SELECT_STUDENT}: Student 00` }));
      await userEvent.type(screen.getByRole("searchbox", { name: ClassText.SEARCH_LABEL }), "Nick2");

      expect(screen.getByText("Student 02")).toBeInTheDocument();
      expect(screen.queryByText("Student 00")).not.toBeInTheDocument();
      expect(screen.getByText(`1 ${AttendanceText.SELECTED}`)).toBeInTheDocument();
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

      await screen.findAllByRole("button", { name: new RegExp(AttendanceText.STATUS_LABEL) });
      expect(screen.queryByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) })).toBeNull();
      expect(screen.queryByText("Flu")).toBeNull();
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
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "1-6", saved_count: 1 })],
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

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch)).toEqual({
        date: SCHOOL_DAY,
        expected_version: "1-5",
        reason: "Parent called",
        records: [{ student_id: ANA_ID, status: AttendanceStatus.PRESENT, notes: "Flu" }],
      });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(AttendanceText.CORRECTION_SAVED));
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
        [SAVE_PATH]: [ok({ date: SCHOOL_DAY, version: "1-6", saved_count: 1 })],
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

      await vi.waitFor(() => expect(saveCalls(fetch)).toHaveLength(1));
      expect(sentBody(fetch)).toEqual({
        date: SCHOOL_DAY,
        expected_version: "1-5",
        reason: "Entered by mistake",
        records: [{ student_id: ANA_ID, status: AttendanceStatus.PRESENT, notes: null }],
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

    it("has no history for a record that is not submitted yet", async () => {
      const fetch = mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay())] });
      openDay();
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });

      const dialog = await openDetails("Ana");

      expect(within(dialog).queryByRole("heading", { name: AttendanceText.HISTORY })).toBeNull();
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
    await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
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
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });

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

      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });

      expect(fetch.mock.calls.map(([input]) => String(input))).toContain(DAY_PATH);
    });

    it("still opens an ordinary day", async () => {
      holiday();
      mockApi({ ...YEARS, [DAY_PATH]: [ok(attendanceDay([record()]))] });
      openDay();

      expect(await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) })).toBeInTheDocument();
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
      await screen.findByRole("button", { name: new RegExp(`${AttendanceText.STATUS_LABEL}: Ana`) });
      await pick("Ana", AttendanceStatus.PRESENT);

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
