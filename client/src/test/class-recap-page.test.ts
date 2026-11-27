import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, classAttendanceRecapPath } from "#lib/constants/api.ts";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ButtonLabel, ChartText, ClassText, RecapText } from "#lib/constants/copy.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validSemester } from "./academic-fixtures.ts";
import { attendanceRecap, recapStudent } from "./attendance-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: { params: { id: "7c1e0000-0000-4000-8000-000000000001" } } }));

const { default: RecapPage } = await import("#lib/components/recap/ClassAttendanceOverview.svelte");

const TODAY = "2026-11-02";
const recapPath = (from: string, to: string) => classAttendanceRecapPath(CLASS_ID, from, to);
const YEARS = { [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])] };
const todayRecap = attendanceRecap(
  [recapStudent({ days: [AttendanceStatus.PRESENT], totals: { PRESENT: 1, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, NOT_RECORDED: 0 }, attendance_rate: 100 })],
  { from: TODAY, to: TODAY, school_days: [TODAY] },
);
const WEEK = recapPath(TODAY, TODAY);

const headers = () => within(screen.getByRole("table")).getAllByRole("columnheader").map((header) => header.textContent?.trim());
const bodyRow = (index = 0) => within(screen.getByRole("table")).getAllByRole("row")[index + 1]!;
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const SEMESTER_CHOICE = /^(Semester|Mid Semester|After Mid Semester) \d/;
const tab = (name: string) => screen.getByRole("radio", { name });
const tabNames = () => screen.getAllByRole("radio").map((radio) => radio.parentElement?.textContent?.trim());
// A tab picks the period; a semester or one of its halves is picked on the Semester tab.
const choose = async (label: string) => {
  if (!SEMESTER_CHOICE.test(label)) return userEvent.click(tab(label));
  await userEvent.click(tab(RecapText.SEMESTER));
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${RecapText.SEMESTER_PICK}`) }));
  await userEvent.click(screen.getByRole("option", { name: label }));
};
const requested = (fetch: ReturnType<typeof vi.fn>) => fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.includes("/recap"));

describe("the attendance part of the class Overview", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("starts with five stable weekday slots for this week", async () => {
    mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)] });
    render(RecapPage);

    await screen.findByRole("table");
    expect(headers()).toEqual(["No.", "NIS", "Student", "Mon 2 Nov", "Tue 3 Nov", "Wed 4 Nov", "Thu 5 Nov", "Fri 6 Nov", "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.RATE]);
    expect(cells(bodyRow())).toEqual(["1", "2400123", "Ana", "P", "-", "-", "-", "-", "1", "0", "0", "0", "0", "100%"]);
    expect(screen.getAllByLabelText("Future date")).toHaveLength(4);
    expect(screen.getByText(RecapText.LEGEND)).toBeInTheDocument();
    expect(screen.getByText(RecapText.THIS_WEEK)).toBeInTheDocument();
  });

  it("goes back a week and stops at the current one going forward", async () => {
    const lastWeek = recapPath("2026-10-26", "2026-10-30");
    const fetch = mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [lastWeek]: [ok(attendanceRecap())] });
    render(RecapPage);
    await screen.findByRole("table");
    expect(screen.getByRole("button", { name: RecapText.NEXT })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: RecapText.PREVIOUS }));

    await vi.waitFor(() => expect(headers()).toContain("Fri 30 Oct"));
    expect(requested(fetch)).toEqual([WEEK, lastWeek]);
    expect(screen.getByText(RecapText.LAST_WEEK)).toHaveAttribute("title", expect.stringContaining("Monday, 26 October 2026"));
    expect(screen.getByRole("button", { name: RecapText.NEXT })).not.toBeDisabled();
  });

  it("shows a month as stable totals", async () => {
    const month = recapPath("2026-11-01", TODAY);
    mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [month]: [ok(todayRecap)] });
    render(RecapPage);
    await screen.findByRole("table");

    await choose(RecapText.MONTH);

    await vi.waitFor(() => expect(screen.getByText(RecapText.THIS_MONTH)).toBeInTheDocument());
    expect(headers()).toEqual(["No.", "NIS", "Student", "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.NOT_RECORDED, RecapText.RATE]);
    expect(screen.queryByText(RecapText.LEGEND)).toBeNull();
  });

  it("shows a day as one full status column", async () => {
    mockApi({ ...YEARS, [WEEK]: [ok(todayRecap), ok(todayRecap)] });
    render(RecapPage);
    await screen.findByRole("table");

    await choose(RecapText.DAY);

    await vi.waitFor(() => expect(headers()).toEqual(["No.", "NIS", "Student", RecapText.STATUS]));
    expect(cells(bodyRow())).toEqual(["1", "2400123", "Ana", "Present"]);
    expect(screen.getByText(RecapText.TODAY)).toHaveAttribute("title", "Monday, 2 November 2026");
  });

  it("shows a semester as totals only, clamped to today", async () => {
    const semester = recapPath("2026-07-01", "2026-10-01");
    const fetch = mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [semester]: [ok(attendanceRecap([recapStudent()], { from: "2026-07-01", to: "2026-10-01" }))] });
    render(RecapPage);
    await screen.findByRole("table");

    await choose("Semester 1");

    await vi.waitFor(() => expect(headers()).toContain(RecapText.NOT_RECORDED));
    expect(headers()).toEqual(["No.", "NIS", "Student", "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.NOT_RECORDED, RecapText.RATE]);
    expect(cells(bodyRow())).toEqual(["1", "2400123", "Ana", "2", "1", "1", "0", "0", "1", "75%"]);
    expect(screen.queryByText(RecapText.LEGEND)).toBeNull();
    expect(screen.getByText(RecapText.TRUNCATED)).toBeInTheDocument();
    expect(requested(fetch).at(-1)).toBe(semester);
  });

  it("asks for the first half of a semester up to its mid semester date", async () => {
    const half = recapPath("2026-07-01", "2026-09-30");
    const fetch = mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [half]: [ok(attendanceRecap())] });
    render(RecapPage);
    await screen.findByRole("table");

    await choose("Mid Semester 1");

    await vi.waitFor(() => expect(requested(fetch)).toContain(half));
    await screen.findByRole("table");
    expect(screen.queryByText(RecapText.TRUNCATED)).toBeNull();
  });

  it("says a period has not started and asks the server for nothing", async () => {
    const fetch = mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)] });
    render(RecapPage);
    await screen.findByRole("table");

    await choose("Semester 2");

    expect(await screen.findByText(RecapText.NOT_STARTED)).toBeInTheDocument();
    // The Semester tab opens on the first semester; the second one, which has not begun, is never asked for.
    expect(requested(fetch).filter((url) => url.includes("2026-12-31"))).toEqual([]);
  });

  it("waits for a custom range, then checks it", async () => {
    const range = recapPath("2026-10-01", "2026-10-31");
    const fetch = mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [range]: [ok(attendanceRecap())] });
    render(RecapPage);
    await screen.findByRole("table");

    await choose(RecapText.CUSTOM);
    expect(await screen.findByText(RecapText.PICK_RANGE)).toBeInTheDocument();

    await fireEvent.input(screen.getByLabelText(RecapText.FROM_LABEL), { target: { value: "2026-10-10" } });
    await fireEvent.input(screen.getByLabelText(RecapText.TO_LABEL), { target: { value: "2026-10-01" } });
    expect(await screen.findByText(RecapText.RANGE_ORDER)).toBeInTheDocument();

    await fireEvent.input(screen.getByLabelText(RecapText.FROM_LABEL), { target: { value: "2026-10-01" } });
    await fireEvent.input(screen.getByLabelText(RecapText.TO_LABEL), { target: { value: "2026-10-31" } });

    await vi.waitFor(() => expect(requested(fetch)).toContain(range));
    expect(screen.getByLabelText(RecapText.FROM_LABEL)).toHaveAttribute("min", "2026-07-01");
    expect(screen.getByLabelText(RecapText.TO_LABEL)).toHaveAttribute("max", TODAY);
  });

  it("offers the whole academic year when there are no semesters", async () => {
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ semesters: [] })])], [WEEK]: [ok(todayRecap)] });
    render(RecapPage);
    await screen.findByRole("table");

    expect(tabNames()).toEqual(["Day", "Week", "Month", RecapText.ACADEMIC_YEAR, "Custom Range"]);
  });

  it("leaves out the halves of a semester without a mid semester date", async () => {
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ semesters: [validSemester({ half_end_date: null })] })])], [WEEK]: [ok(todayRecap)] });
    render(RecapPage);
    await screen.findByRole("table");

    expect(tabNames()).toEqual(["Day", "Week", "Month", RecapText.SEMESTER, "Custom Range"]);
    await userEvent.click(tab(RecapText.SEMESTER));
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${RecapText.SEMESTER_PICK}`) }));
    expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual(["Semester 1"]);
  });

  it("says so when the class has no students in the period", async () => {
    mockApi({ ...YEARS, [WEEK]: [ok(attendanceRecap([], { from: TODAY, to: TODAY, school_days: [TODAY] }))] });
    render(RecapPage);

    expect(await screen.findByText(RecapText.NO_STUDENTS)).toBeInTheDocument();
  });

  it("says so when there is no active academic year", async () => {
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ is_active: false })])] });
    render(RecapPage);

    expect(await screen.findByText(RecapText.NO_YEAR)).toBeInTheDocument();
  });

  it("shows no access for someone who may not see the class", async () => {
    mockApi({ ...YEARS, [WEEK]: [{ status: 403 }] });
    render(RecapPage);

    expect(await screen.findByText(ClassText.FORBIDDEN_MESSAGE)).toBeInTheDocument();
  });

  it("shows the failure state and tries again", async () => {
    mockApi({ ...YEARS, [WEEK]: [{ status: 503 }, ok(todayRecap)] });
    render(RecapPage);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  it("keeps the newest pick when an older answer arrives late", async () => {
    const semester = recapPath("2026-07-01", "2026-10-01");
    const pending = new Map<string, (response: Response) => void>();
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith(ApiPath.ACADEMIC_YEARS)) return Promise.resolve(json({ data: [validAcademicYear()] }));
        return new Promise<Response>((resolve) => pending.set(url, resolve));
      }),
    );
    render(RecapPage);
    await vi.waitFor(() => expect(pending.has(WEEK)).toBe(true));

    await choose("Semester 1");
    await vi.waitFor(() => expect(pending.has(semester)).toBe(true));
    pending.get(semester)!(json({ data: attendanceRecap([recapStudent()], { from: "2026-07-01", to: "2026-10-01" }) }));
    await vi.waitFor(() => expect(headers()).toContain(RecapText.NOT_RECORDED));
    pending.get(WEEK)!(json({ data: todayRecap }));
    await new Promise((resolve) => setTimeout(resolve, 20));

    // The columns follow the pick, so the rows are what shows which answer is on screen.
    expect(cells(bodyRow())).toEqual(["1", "2400123", "Ana", "2", "1", "1", "0", "0", "1", "75%"]);
  });

  describe("export", () => {
    let saved: { name: string; text: Promise<string> }[] = [];
    let blobs: Blob[] = [];

    beforeEach(() => {
      saved = [];
      blobs = [];
      URL.createObjectURL = vi.fn((blob: Blob) => {
        blobs.push(blob);
        return "blob:recap";
      });
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
        // Blob.text() drops the byte order mark, so decode it by hand to keep it.
        saved.push({ name: this.download, text: blobs.at(-1)!.arrayBuffer().then((bytes) => new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)) });
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("downloads what is on screen as a CSV named after the period", async () => {
      mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)] });
      render(RecapPage);
      await screen.findByRole("table");

      await userEvent.click(screen.getByRole("button", { name: RecapText.EXPORT }));

      expect(saved).toHaveLength(1);
      expect(saved[0]!.name).toBe(`attendance-recap-${TODAY}_${TODAY}.csv`);
      const text = await saved[0]!.text;
      expect(text.startsWith("\uFEFF")).toBe(true);
      expect(text).toContain("No.,NIS,Student,2026-11-02,2026-11-03,2026-11-04,2026-11-05,2026-11-06,Present");
      expect(text).toContain("1,2400123,Ana,Present,,,,,1,0,0,0,0,100");
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:recap");
    });

    it("exports only totals for a period shown as totals", async () => {
      const semester = recapPath("2026-07-01", "2026-10-01");
      mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [semester]: [ok(attendanceRecap([recapStudent()], { from: "2026-07-01", to: "2026-10-01" }))] });
      render(RecapPage);
      await screen.findByRole("table");
      await choose("Semester 1");
      await vi.waitFor(() => expect(headers()).toContain(RecapText.NOT_RECORDED));

      await userEvent.click(screen.getByRole("button", { name: RecapText.EXPORT }));

      expect(saved[0]!.name).toBe("attendance-recap-2026-07-01_2026-10-01.csv");
      const text = await saved[0]!.text;
      expect(text).toContain("No.,NIS,Student,Present,Late,Sick,Excused,Unexcused,Not Recorded,Attendance Rate (%)");
      expect(text).not.toContain("2026-10-26");
    });

    it("is off while the class has no students to export", async () => {
      mockApi({ ...YEARS, [WEEK]: [ok(attendanceRecap([]))] });
      render(RecapPage);
      await screen.findByText(RecapText.NO_STUDENTS);

      expect(screen.getByRole("button", { name: RecapText.EXPORT })).toBeDisabled();
    });

    it("is off when the period can not be shown", async () => {
      mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)] });
      render(RecapPage);
      await screen.findByRole("table");

      await choose("Custom Range");

      expect(screen.getByRole("button", { name: RecapText.EXPORT })).toBeDisabled();
    });
  });

  describe("charts", () => {
    it("draws the daily rate and the status breakdown above the table, for the period shown", async () => {
      mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)] });
      render(RecapPage);
      await screen.findByRole("table");

      expect(screen.getByText(ChartText.TREND_TITLE)).toBeInTheDocument();
      expect(screen.getByText(ChartText.COMPOSITION_TITLE)).toBeInTheDocument();
      expect(screen.getByRole("img", { name: new RegExp(ChartText.TREND_TITLE) })).toBeInTheDocument();
      expect(screen.getByRole("list", { name: ChartText.LEGEND })).toBeInTheDocument();
    });

    it("says nothing was recorded, instead of drawing empty charts, when no day has a record", async () => {
      const blank = attendanceRecap([recapStudent({ days: [null], totals: { PRESENT: 0, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, NOT_RECORDED: 1 }, attendance_rate: null })], { from: TODAY, to: TODAY, school_days: [TODAY] });
      mockApi({ ...YEARS, [WEEK]: [ok(blank)] });
      render(RecapPage);
      await screen.findByRole("table");

      expect(screen.getByText(ChartText.NO_DATA)).toBeInTheDocument();
      expect(screen.queryByText(ChartText.TREND_TITLE)).toBeNull();
    });

    it("has no charts for a class without students", async () => {
      mockApi({ ...YEARS, [WEEK]: [ok(attendanceRecap([]))] });
      render(RecapPage);
      await screen.findByText(RecapText.NO_STUDENTS);

      expect(screen.queryByText(ChartText.TREND_TITLE)).toBeNull();
      expect(screen.queryByText(ChartText.NO_DATA)).toBeNull();
    });

    it("follows the period when another is picked", async () => {
      const semester = recapPath("2026-07-01", "2026-10-01");
      const longer = attendanceRecap([recapStudent({ days: [AttendanceStatus.PRESENT, AttendanceStatus.SICK] })], { from: "2026-07-01", to: "2026-10-01", school_days: ["2026-07-01", "2026-07-02"] });
      mockApi({ ...YEARS, [WEEK]: [ok(todayRecap)], [semester]: [ok(longer)] });
      render(RecapPage);
      await screen.findByRole("table");
      expect(screen.getAllByRole("img", { name: new RegExp(`${TODAY} to ${TODAY}`) })).toHaveLength(2);

      await choose("Semester 1");

      await vi.waitFor(() => expect(screen.getAllByRole("img", { name: /2026-07-01 to 2026-07-02/ })).toHaveLength(2));
      expect(screen.queryByRole("img", { name: new RegExp(`${TODAY} to ${TODAY}`) })).toBeNull();
    });
  });
});
