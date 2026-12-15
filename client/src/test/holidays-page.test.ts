import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { MockInstance } from "vitest";
import { ApiPath, holidayPath } from "#lib/constants/api.ts";
import { ButtonLabel, HolidayText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { HOLIDAY_ID, OTHER_HOLIDAY_ID, holidayItem } from "./holiday-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HolidaysPage } = await import("../routes/(app)/holidays/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const LIST = ApiPath.SCHOOL_HOLIDAYS;
const ITEM = holidayPath(HOLIDAY_ID);
const YEARS = { [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])] };
const idul = holidayItem();
const natal = holidayItem({ id: OTHER_HOLIDAY_ID, name: "Natal", start_date: "2026-12-24", end_date: "2026-12-25" });

const renderAs = (permissions: string[] = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]) => {
  session.user = validMe({ permissions });
  return render(HolidaysPage);
};
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) =>
  fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const dialog = () => screen.getByRole("dialog");
const setDate = (label: string, value: string) => fireEvent.input(within(dialog()).getByLabelText(label), { target: { value } });
const openAdd = async () => {
  await userEvent.click(await screen.findByRole("button", { name: HolidayText.ADD }));
  return dialog();
};
const openRowMenu = async (name: string, item: string) => {
  await userEvent.click(screen.getByRole("button", { name: `${HolidayText.ROW_ACTIONS}: ${name}` }));
  await userEvent.click(screen.getByRole("menuitem", { name: item }));
};

describe("/holidays", () => {
  afterEach(() => {
    session.user = null;
    holidays.reset();
    toast.clear();
    confirm.answer(false);
    vi.unstubAllGlobals();
  });

  describe("the list", () => {
    it("shows each holiday with its days and how many school days it takes, in date order", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([natal, idul])] });
      renderAs();

      await screen.findByRole("table");

      expect(screen.queryByText("Days with no school. Attendance is closed on them and they are left out of every recap.")).toBeNull();
      expect(screen.getByRole("columnheader", { name: "School Days" })).toHaveClass("align-right");
      expect(bodyRows()[0]!.children[3]).toHaveClass("align-right");

      expect(bodyRows().map((row) => cells(row).slice(0, 4))).toEqual([
        ["Idul Fitri", "Mon, 2 Nov 2026", "Wed, 4 Nov 2026", "3"],
        ["Natal", "Thu, 24 Dec 2026", "Fri, 25 Dec 2026", "2"],
      ]);
      expect(screen.getByText(/· 2 holidays · 5 school days off$/)).toBeInTheDocument();
      expect(screen.getByText("Past holidays are greyed. Attendance is not taken on any school day inside a holiday.")).toBeInTheDocument();
    });

    it("hands the list to the calendar every page reads", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([idul])] });
      renderAs();
      await screen.findByRole("table");

      expect(holidays.isHoliday("2026-11-03")).toBe(true);
    });

    it("says so when there are none", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([])] });
      renderAs();

      expect(await screen.findByText(HolidayText.EMPTY)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: HolidayText.ADD })).toBeInTheDocument();
    });

    it("says so when there is no active academic year", async () => {
      mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ is_active: false })])], [LIST]: [ok([])] });
      renderAs();

      expect(await screen.findByText(HolidayText.NO_YEAR)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: HolidayText.ADD })).toBeNull();
    });

    it("keeps the page for attendance managers only, without asking the server", () => {
      const fetch = mockApi({});
      renderAs([Permission.USE, Permission.ATTENDANCE_READ]);

      expect(screen.getByText("You do not teach this class.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: HolidayText.ADD })).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    });

    it("shows the failure state and tries again", async () => {
      mockApi({ ...YEARS, [LIST]: [{ status: 500, body: {} }, ok([idul])] });
      renderAs();

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

      expect(await screen.findByRole("table")).toBeInTheDocument();
    });

    it("previews fixed common holidays and adds the selected dates", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
      onTestFinished(() => ask.mockRestore());
      const common = [
        holidayItem({ id: "0c7e0000-0000-4000-8000-000000000011", name: "Independence Day", start_date: "2026-08-17", end_date: "2026-08-17" }),
        holidayItem({ id: "0c7e0000-0000-4000-8000-000000000012", name: "Christmas Day", start_date: "2026-12-25", end_date: "2026-12-25" }),
        holidayItem({ id: "0c7e0000-0000-4000-8000-000000000013", name: "New Year's Day", start_date: "2027-01-01", end_date: "2027-01-01" }),
        holidayItem({ id: "0c7e0000-0000-4000-8000-000000000014", name: "Pancasila Day", start_date: "2027-06-01", end_date: "2027-06-01" }),
      ];
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([]), ...common.map((holiday) => ({ status: 201, body: { data: holiday } }))] });
      renderAs();
      await screen.findByText(HolidayText.EMPTY);

      await userEvent.click(screen.getByRole("button", { name: HolidayText.ADD_COMMON }));

      expect(screen.getByRole("dialog", { name: HolidayText.COMMON_TITLE })).toBeInTheDocument();
      expect(screen.getByRole("checkbox", { name: "Independence Day, Monday, 17 August 2026" })).toBeChecked();
      expect(screen.queryByText("Labour Day")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: HolidayText.COMMON_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(4));
      expect(calls(fetch, "POST").map(([, init]) => JSON.parse(String((init as RequestInit).body)))).toEqual(common.map((holiday) => ({
        name: holiday.name,
        start_date: holiday.start_date,
        end_date: holiday.end_date,
      })));
      await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: HolidayText.COMMON_TITLE })).toBeNull());
      expect(bodyRows().map((row) => cells(row)[0])).toEqual(["Independence Day", "Christmas Day", "New Year's Day", "Pancasila Day"]);
      expect(toast.items.map((item) => item.message)).toContain(HolidayText.COMMON_ADDED);
    });

    it("does not offer a common date already covered by a holiday", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([natal])] });
      renderAs();
      await screen.findByRole("table");

      await userEvent.click(screen.getByRole("button", { name: HolidayText.ADD_COMMON }));

      expect(screen.queryByText("Christmas Day")).toBeNull();
      expect(screen.getByText("Independence Day")).toBeInTheDocument();
    });
  });

  describe("adding", () => {
    // Saving asks first; these tests answer yes.
    let ask: MockInstance<typeof confirm.ask>;
    beforeEach(() => {
      ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    });
    afterEach(() => ask.mockRestore());

    it("sends the holiday, shows it in the list, and tells the calendar", async () => {
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([natal]), { status: 201, body: { data: idul } }] });
      renderAs();
      await openAdd();

      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "  Idul Fitri ");
      await setDate(HolidayText.START_LABEL, "2026-11-02");
      await setDate(HolidayText.END_LABEL, "2026-11-04");
      // No to the question sends nothing; yes saves.
      ask.mockResolvedValueOnce(false);
      await userEvent.click(within(dialog()).getByRole("button", { name: HolidayText.SAVE }));
      expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: HolidayText.SAVE_TITLE, message: `Idul Fitri: ${HolidayText.SAVE_MESSAGE}` }));
      expect(calls(fetch, "POST")).toHaveLength(0);
      await userEvent.click(within(dialog()).getByRole("button", { name: HolidayText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ name: "Idul Fitri", start_date: "2026-11-02", end_date: "2026-11-04" });
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(bodyRows().map((row) => cells(row)[0])).toEqual(["Idul Fitri", "Natal"]);
      expect(holidays.isHoliday("2026-11-03")).toBe(true);
      expect(toast.items.map((item) => item.message)).toContain(HolidayText.SAVED);
    });

    it("follows the end with the start, for the common one day holiday", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([])] });
      renderAs();
      await openAdd();

      await setDate(HolidayText.START_LABEL, "2026-11-02");

      expect(within(dialog()).getByLabelText(HolidayText.END_LABEL)).toHaveValue("2026-11-02");
    });

    it("counts the characters of the name and stops at the limit", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([])] });
      renderAs();
      await openAdd();
      const name = screen.getByLabelText(HolidayText.NAME_LABEL);

      await fireEvent.input(name, { target: { value: "N".repeat(LIMITS.HOLIDAY_NAME_MAX + 20) } });

      expect(screen.getByText(`${LIMITS.HOLIDAY_NAME_MAX}/${LIMITS.HOLIDAY_NAME_MAX}`)).toBeInTheDocument();
      expect(name).toHaveValue("N".repeat(LIMITS.HOLIDAY_NAME_MAX));
    });

    it("keeps Save off, and says why, until the name and days are right", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([])] });
      renderAs();
      await openAdd();
      const save = within(dialog()).getByRole("button", { name: HolidayText.SAVE });
      expect(save).toBeDisabled();
      expect(within(dialog()).queryByText(HolidayText.NAME_REQUIRED)).toBeNull();

      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "x");
      await userEvent.clear(screen.getByLabelText(HolidayText.NAME_LABEL));
      expect(within(dialog()).getByText(HolidayText.NAME_REQUIRED)).toBeInTheDocument();

      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "Libur");
      await setDate(HolidayText.START_LABEL, "2026-11-07");
      await setDate(HolidayText.END_LABEL, "2026-11-08");
      expect(within(dialog()).getByText(HolidayText.NO_SCHOOL_DAY)).toBeInTheDocument();
      expect(save).toBeDisabled();

      await setDate(HolidayText.END_LABEL, "2026-11-10");
      expect(within(dialog()).queryByText(HolidayText.NO_SCHOOL_DAY)).toBeNull();
      expect(save).toBeEnabled();
    });

    it.each([
      ["an end before the start", "2026-11-05", "2026-11-02", RecapText.RANGE_ORDER],
      ["a holiday that is too long", "2026-08-03", "2026-12-01", HolidayText.TOO_LONG],
    ])("refuses %s", async (_, start, end, message) => {
      mockApi({ ...YEARS, [LIST]: [ok([])] });
      renderAs();
      await openAdd();
      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "Libur");

      await setDate(HolidayText.START_LABEL, start);
      await setDate(HolidayText.END_LABEL, end);

      expect(within(dialog()).getByText(message)).toBeInTheDocument();
      expect(within(dialog()).getByRole("button", { name: HolidayText.SAVE })).toBeDisabled();
    });

    it("shows why the server refused, keeps the form open, and drops the reason when something is changed", async () => {
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([idul]), { status: 409, body: { errors: "This holiday overlaps another holiday" } }] });
      renderAs();
      await openAdd();
      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "Libur");
      await setDate(HolidayText.START_LABEL, "2026-11-03");
      await userEvent.click(within(dialog()).getByRole("button", { name: HolidayText.SAVE }));

      expect(await within(dialog()).findByRole("alert")).toHaveTextContent("This holiday overlaps another holiday");
      expect(bodyRows()).toHaveLength(1);
      expect(calls(fetch, "POST")).toHaveLength(1);

      await setDate(HolidayText.START_LABEL, "2026-11-10");
      expect(within(dialog()).queryByRole("alert")).toBeNull();
    });

    it("says something went wrong and keeps the form when the save fails", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([]), { status: 500, body: {} }] });
      renderAs();
      await openAdd();
      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "Libur");
      await setDate(HolidayText.START_LABEL, "2026-11-02");

      await userEvent.click(within(dialog()).getByRole("button", { name: HolidayText.SAVE }));

      await vi.waitFor(() => expect(toast.items.length).toBeGreaterThan(0));
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("closes without saving", async () => {
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([])] });
      renderAs();
      await openAdd();

      await userEvent.click(within(dialog()).getByRole("button", { name: ButtonLabel.CANCEL }));

      expect(screen.queryByRole("dialog")).toBeNull();
      expect(calls(fetch, "POST")).toHaveLength(0);
    });
  });

  describe("changing", () => {
    // Saving asks first; these tests answer yes.
    let ask: MockInstance<typeof confirm.ask>;
    beforeEach(() => {
      ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    });
    afterEach(() => ask.mockRestore());

    it("opens a holiday with its values, saves the change, and keeps one row for it", async () => {
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([idul, natal])], [ITEM]: [ok(holidayItem({ name: "Lebaran" }))] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Idul Fitri", HolidayText.EDIT);
      expect(within(dialog()).getByRole("heading", { name: HolidayText.EDIT_TITLE })).toBeInTheDocument();
      expect(screen.getByLabelText(HolidayText.NAME_LABEL)).toHaveValue("Idul Fitri");
      expect(within(dialog()).getByLabelText(HolidayText.START_LABEL)).toHaveValue("2026-11-02");
      await userEvent.clear(screen.getByLabelText(HolidayText.NAME_LABEL));
      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), "Lebaran");
      await userEvent.click(within(dialog()).getByRole("button", { name: HolidayText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      await vi.waitFor(() => expect(bodyRows().map((row) => cells(row)[0])).toEqual(["Lebaran", "Natal"]));
    });

    it("keeps Save off for a holiday that was not changed", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([idul])] });
      renderAs();
      await screen.findByRole("table");
      await openRowMenu("Idul Fitri", HolidayText.EDIT);
      expect(within(dialog()).getByRole("button", { name: HolidayText.SAVE })).toBeDisabled();

      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), " 2");

      expect(within(dialog()).getByRole("button", { name: HolidayText.SAVE })).toBeEnabled();
    });

    it("reloads the list when the holiday was removed by someone else", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([idul]), ok([])], [ITEM]: [{ status: 404, body: { errors: "Holiday not found" } }] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Idul Fitri", HolidayText.EDIT);
      await userEvent.type(screen.getByLabelText(HolidayText.NAME_LABEL), " 2");
      await userEvent.click(within(dialog()).getByRole("button", { name: HolidayText.SAVE }));

      expect(await screen.findByText(HolidayText.EMPTY)).toBeInTheDocument();
    });
  });

  describe("deleting", () => {
    it("asks first, naming the holiday, and removes it after a yes", async () => {
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([idul, natal])], [ITEM]: [ok({ id: HOLIDAY_ID })] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Idul Fitri", HolidayText.DELETE);
      expect(confirm.request).toMatchObject({ title: HolidayText.DELETE_TITLE, message: expect.stringContaining("Idul Fitri") });
      confirm.answer(true);

      await vi.waitFor(() => expect(bodyRows().map((row) => cells(row)[0])).toEqual(["Natal"]));
      expect(calls(fetch, "DELETE")).toHaveLength(1);
      expect(holidays.isHoliday("2026-11-03")).toBe(false);
      expect(toast.items.map((item) => item.message)).toContain(HolidayText.DELETED);
    });

    it("sends nothing after a no", async () => {
      const fetch = mockApi({ ...YEARS, [LIST]: [ok([idul])] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Idul Fitri", HolidayText.DELETE);
      confirm.answer(false);
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(calls(fetch, "DELETE")).toHaveLength(0);
      expect(bodyRows()).toHaveLength(1);
    });

    it("drops a holiday that is already gone, without saying it was deleted", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([idul])], [ITEM]: [{ status: 404, body: { errors: "Holiday not found" } }] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Idul Fitri", HolidayText.DELETE);
      confirm.answer(true);

      expect(await screen.findByText(HolidayText.EMPTY)).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).not.toContain(HolidayText.DELETED);
    });

    it("keeps the holiday and says something went wrong when deleting fails", async () => {
      mockApi({ ...YEARS, [LIST]: [ok([idul])], [ITEM]: [{ status: 500, body: {} }] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Idul Fitri", HolidayText.DELETE);
      confirm.answer(true);

      await vi.waitFor(() => expect(toast.items.length).toBeGreaterThan(0));
      expect(bodyRows()).toHaveLength(1);
    });
  });
});
