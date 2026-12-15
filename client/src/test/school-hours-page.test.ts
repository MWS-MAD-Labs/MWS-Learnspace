import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockInstance } from "vitest";
import { ApiPath, schoolHourPath } from "#lib/constants/api.ts";
import { ButtonLabel, ClassText, SchoolHourText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Weekday } from "#lib/constants/school-hour.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { UNIT, mockApi, ok, validClass } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { HOUR_ID, KINDERGARTEN_UNIT, OTHER_HOUR_ID, schoolHourItem } from "./school-hour-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: SchoolHoursPage } = await import("../routes/(app)/school-hours/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { schoolHours } = await import("#lib/stores/school-hours.svelte.ts");

const LIST = ApiPath.SCHOOL_HOURS;
const ITEM = schoolHourPath(HOUR_ID);
const MANAGE = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];
const CLASSES = { [ApiPath.CLASSES]: [ok([validClass()])] };
const regular = schoolHourItem();
const kinder = schoolHourItem({ id: OTHER_HOUR_ID, name: "Kinder", unit: KINDERGARTEN_UNIT, start_time: "07:30", end_time: "12:00", days: [Weekday.MONDAY, Weekday.WEDNESDAY] });

const renderAs = (permissions: string[] = MANAGE) => {
  session.user = validMe({ permissions });
  return render(SchoolHoursPage);
};
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));
const dialog = () => screen.getByRole("dialog");
const openAdd = async () => {
  await userEvent.click(await screen.findByRole("button", { name: SchoolHourText.ADD }));
  return dialog();
};
const type = (label: string, value: string) => fireEvent.input(within(dialog()).getByLabelText(label), { target: { value } });
const chooseUnit = async (name: string) => {
  await userEvent.click(within(dialog()).getByRole("button", { name: new RegExp(`^${SchoolHourText.UNIT_LABEL}`) }));
  await userEvent.click(screen.getByRole("option", { name }));
};
const fillValid = async () => {
  await chooseUnit(UNIT.name);
  await type(SchoolHourText.NAME_LABEL, "Regular");
  await type(SchoolHourText.START_LABEL, "07:00");
  await type(SchoolHourText.END_LABEL, "15:00");
};
const openRowMenu = async (name: string, item: string) => {
  await userEvent.click(screen.getByRole("button", { name: `${SchoolHourText.ROW_ACTIONS}: ${name}` }));
  await userEvent.click(screen.getByRole("menuitem", { name: item }));
};

describe("/school-hours", () => {
  afterEach(() => {
    session.user = null;
    schoolHours.reset();
    toast.clear();
    confirm.answer(false);
    vi.unstubAllGlobals();
  });

  describe("the list", () => {
    it("shows one value per cell, units by name", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([kinder, regular])] });
      renderAs();

      await screen.findByRole("table");

      expect(bodyRows().map((row) => cells(row).slice(0, 7))).toEqual([
        ["Elementary", "Regular", "Mon to Fri", "07:00", "15:00", "-", "-"],
        ["Kindergarten", "Kinder", "Mon, Wed", "07:30", "12:00", "-", "-"],
      ]);
      expect(screen.getByText("2 units · 2 schedules")).toBeInTheDocument();
      expect(screen.getByRole("columnheader", { name: "Starts" })).toHaveClass("align-right");
      expect(screen.getByRole("columnheader", { name: "School Hours Actions" })).toHaveTextContent("");
    });

    it("hands the list to the clock every page reads", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([regular])] });
      renderAs();
      await screen.findByRole("table");

      expect(schoolHours.items).toEqual([regular]);
      expect(schoolHours.loaded).toBe(true);
    });

    it("says so when there are none, and still offers to add", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([])] });
      renderAs();

      expect(await screen.findByText(SchoolHourText.EMPTY)).toBeInTheDocument();
      expect(screen.getByText(SchoolHourText.EMPTY_MESSAGE)).toBeInTheDocument();
      expect(screen.queryByText("When each unit starts and ends. A schedule with dates replaces the regular one on those days.")).toBeNull();
      const addButton = screen.getByRole("button", { name: SchoolHourText.ADD });
      await userEvent.click(addButton);
      expect(screen.getByRole("dialog", { name: SchoolHourText.ADD_TITLE })).toBeInTheDocument();
    });

    it("keeps the page for attendance managers, without asking the server", () => {
      const fetch = mockApi({});
      renderAs([Permission.USE, Permission.ATTENDANCE_READ]);

      expect(screen.getByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: SchoolHourText.ADD })).toBeNull();
      expect(fetch).not.toHaveBeenCalled();
    });

    it("shows the failure state and tries again", async () => {
      mockApi({ ...CLASSES, [LIST]: [{ status: 500, body: {} }, ok([regular])] });
      renderAs();

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

      expect(await screen.findByRole("table")).toBeInTheDocument();
    });

    it("still lists the schedules when the classes can not be read", async () => {
      mockApi({ [ApiPath.CLASSES]: [{ status: 500, body: {} }], [LIST]: [ok([regular])] });
      renderAs();

      expect(await screen.findByRole("table")).toBeInTheDocument();
    });
  });

  describe("adding", () => {
    // Saving asks first; these tests answer yes.
    let ask: MockInstance<typeof confirm.ask>;
    beforeEach(() => {
      ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    });
    afterEach(() => ask.mockRestore());

    it("sends the unit, name, times, the whole week and no dates, then lists it and tells the clock", async () => {
      const added = schoolHourItem({ id: OTHER_HOUR_ID, name: "Regular" });
      const fetch = mockApi({ ...CLASSES, [LIST]: [ok([]), { status: 201, body: { data: added } }] });
      renderAs();
      await openAdd();

      await fillValid();
      ask.mockResolvedValueOnce(false);
      await userEvent.click(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE }));
      expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: SchoolHourText.SAVE_TITLE, message: expect.stringContaining(SchoolHourText.SAVE_MESSAGE) }));
      expect(calls(fetch, "POST")).toHaveLength(0);
      await userEvent.click(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(bodyOf(calls(fetch, "POST")[0]!)).toEqual({
        unit_id: UNIT.id,
        name: "Regular",
        start_time: "07:00",
        end_time: "15:00",
        days: [Weekday.MONDAY, Weekday.TUESDAY, Weekday.WEDNESDAY, Weekday.THURSDAY, Weekday.FRIDAY],
        start_date: null,
        end_date: null,
      });
      expect(await screen.findByRole("table")).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(SchoolHourText.SAVED);
      expect(schoolHours.items).toEqual([added]);
    });

    it("sends the days that were left checked, and a dated range", async () => {
      const fetch = mockApi({ ...CLASSES, [LIST]: [ok([]), { status: 201, body: { data: regular } }] });
      renderAs();
      await openAdd();
      await fillValid();

      for (const day of ["Tue", "Wed", "Thu"]) await userEvent.click(within(dialog()).getByRole("checkbox", { name: day }));
      await type(SchoolHourText.FROM_LABEL, "2027-03-01");
      await type(SchoolHourText.TO_LABEL, "2027-03-30");
      await userEvent.click(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(bodyOf(calls(fetch, "POST")[0]!)).toMatchObject({ days: [Weekday.MONDAY, Weekday.FRIDAY], start_date: "2027-03-01", end_date: "2027-03-30" });
    });

    it("opens without errors, and cannot save until the form is complete", async () => {
      const fetch = mockApi({ ...CLASSES, [LIST]: [ok([])] });
      renderAs();
      await openAdd();

      expect(within(dialog()).queryByText(SchoolHourText.NAME_REQUIRED)).toBeNull();
      expect(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE })).toBeDisabled();
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("shows what is wrong after the field is touched: order of times, days, and half a range", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([])] });
      renderAs();
      await openAdd();
      await fillValid();

      await type(SchoolHourText.START_LABEL, "16:00");
      expect(await within(dialog()).findByText(SchoolHourText.TIME_ORDER)).toBeInTheDocument();
      await type(SchoolHourText.START_LABEL, "07:00");

      for (const day of ["Mon", "Tue", "Wed", "Thu", "Fri"]) await userEvent.click(within(dialog()).getByRole("checkbox", { name: day }));
      expect(await within(dialog()).findByText(SchoolHourText.DAYS_REQUIRED)).toBeInTheDocument();
      await userEvent.click(within(dialog()).getByRole("checkbox", { name: "Mon" }));

      await type(SchoolHourText.FROM_LABEL, "2027-03-01");
      expect(await within(dialog()).findByText(SchoolHourText.DATES_TOGETHER)).toBeInTheDocument();
      expect(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE })).toBeDisabled();
    });

    it("limits the name and shows the count", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([])] });
      renderAs();
      await openAdd();

      const name = within(dialog()).getByLabelText(SchoolHourText.NAME_LABEL);
      expect(name).toHaveAttribute("maxlength", String(LIMITS.SCHOOL_HOUR_NAME_MAX));
      expect(within(dialog()).getByText(`0/${LIMITS.SCHOOL_HOUR_NAME_MAX}`)).toBeInTheDocument();
      await type(SchoolHourText.NAME_LABEL, "x".repeat(LIMITS.SCHOOL_HOUR_NAME_MAX + 20));
      expect(name).toHaveValue("x".repeat(LIMITS.SCHOOL_HOUR_NAME_MAX));
    });

    it("offers the units that come with the classes, and the ones that already have a schedule", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([kinder])] });
      renderAs();
      await openAdd();

      await userEvent.click(within(dialog()).getByRole("button", { name: new RegExp(`^${SchoolHourText.UNIT_LABEL}`) }));

      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual([UNIT.name, KINDERGARTEN_UNIT.name]);
    });

    it("shows what the server refused and keeps the form", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([]), { status: 409, body: { errors: "This unit already has a regular schedule on one of these days" } }] });
      renderAs();
      await openAdd();
      await fillValid();

      await userEvent.click(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE }));

      expect(await within(dialog()).findByText("This unit already has a regular schedule on one of these days")).toBeInTheDocument();
      expect(dialog()).toBeInTheDocument();
    });
  });

  describe("changing and removing", () => {
    // Saving asks first; these tests answer yes. Removing asks through the dialog itself.
    let ask: MockInstance<typeof confirm.ask> | null = null;
    const answerYes = () => {
      ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    };
    afterEach(() => {
      ask?.mockRestore();
      ask = null;
    });

    it("fills the form from the entry and sends a PUT to it", async () => {
      answerYes();
      const changed = schoolHourItem({ end_time: "14:00" });
      const fetch = mockApi({ ...CLASSES, [LIST]: [ok([regular])], [ITEM]: [ok(changed)] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Elementary, Regular", SchoolHourText.EDIT);
      expect(within(dialog()).getByLabelText(SchoolHourText.NAME_LABEL)).toHaveValue("Regular");
      expect(within(dialog()).getByLabelText(SchoolHourText.END_LABEL)).toHaveValue("15:00");
      await type(SchoolHourText.END_LABEL, "14:00");
      await userEvent.click(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(bodyOf(calls(fetch, "PUT")[0]!)).toMatchObject({ end_time: "14:00", unit_id: UNIT.id });
      await vi.waitFor(() => expect(cells(bodyRows()[0]!)[4]).toBe("14:00"));
      expect(bodyRows()).toHaveLength(1);
    });

    it("keeps Save off for an entry that was not changed", async () => {
      mockApi({ ...CLASSES, [LIST]: [ok([regular])] });
      renderAs();
      await screen.findByRole("table");
      await openRowMenu("Elementary, Regular", SchoolHourText.EDIT);
      expect(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE })).toBeDisabled();

      await type(SchoolHourText.NAME_LABEL, "Regular changed");

      expect(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE })).toBeEnabled();
    });

    it("reloads when the entry was removed by someone else meanwhile", async () => {
      answerYes();
      mockApi({ ...CLASSES, [LIST]: [ok([regular]), ok([])], [ITEM]: [{ status: 404, body: { errors: "School hour not found" } }] });
      renderAs();
      await screen.findByRole("table");
      await openRowMenu("Elementary, Regular", SchoolHourText.EDIT);
      await type(SchoolHourText.NAME_LABEL, "Regular changed");

      await userEvent.click(within(dialog()).getByRole("button", { name: SchoolHourText.SAVE }));

      expect(await screen.findByText(SchoolHourText.EMPTY)).toBeInTheDocument();
    });

    it("asks before deleting, then removes the entry and tells the clock", async () => {
      const fetch = mockApi({ ...CLASSES, [LIST]: [ok([regular, kinder])], [ITEM]: [ok({ id: HOUR_ID })] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Elementary, Regular", SchoolHourText.DELETE);
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      expect(confirm.request?.title).toBe(SchoolHourText.DELETE_TITLE);
      expect(calls(fetch, "DELETE")).toHaveLength(0);
      confirm.answer(true);

      await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
      await vi.waitFor(() => expect(bodyRows()).toHaveLength(1));
      expect(toast.items.map((item) => item.message)).toContain(SchoolHourText.DELETED);
      expect(schoolHours.items.map((item) => item.id)).toEqual([OTHER_HOUR_ID]);
    });

    it("sends nothing when the manager says no", async () => {
      const fetch = mockApi({ ...CLASSES, [LIST]: [ok([regular])] });
      renderAs();
      await screen.findByRole("table");

      await openRowMenu("Elementary, Regular", SchoolHourText.DELETE);
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      confirm.answer(false);

      await vi.waitFor(() => expect(confirm.request).toBeNull());
      expect(calls(fetch, "DELETE")).toHaveLength(0);
      expect(bodyRows()).toHaveLength(1);
    });
  });
});
