import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { ClockText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";
import { KINDERGARTEN_UNIT, OTHER_HOUR_ID, schoolHourItem } from "./school-hour-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: ClockPanel } = await import("#lib/components/dashboard/ClockPanel.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { schoolHours } = await import("#lib/stores/school-hours.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

// Wednesday 4 November 2026, school time.
const at = (time: string, date = "2026-11-04") => new Date(`${date}T${time}+07:00`);
const elementary = schoolHourItem({ start_time: "07:00", end_time: "15:00" });
const kinder = schoolHourItem({ id: OTHER_HOUR_ID, name: "Kinder", unit: KINDERGARTEN_UNIT, start_time: "07:30", end_time: "12:00" });
const HOURS = ApiPath.SCHOOL_HOURS;

const renderAs = (permissions: string[] = [Permission.USE]) => {
  session.user = validMe({ permissions });
  return render(ClockPanel);
};
const panel = () => screen.getByRole("region", { name: ClockText.LABEL });
const headline = () => panel().querySelector(".headline");
const allUnits = () => [...screen.getByRole("list", { name: ClockText.UNITS }).querySelectorAll("li")].map((item) => item.textContent);

describe("ClockPanel", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(at("11:00:00"));
    holidays.set([]);
  });

  afterEach(() => {
    session.user = null;
    schoolHours.reset();
    holidays.reset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("what is on the screen", () => {
    it("shows the time big and the date short, with nothing else when no hours are set", async () => {
      mockApi({ [ApiPath.SCHOOL_HOURS]: [ok([])] });
      renderAs();
      await vi.waitFor(() => expect(schoolHours.loaded).toBe(true));

      expect(screen.getByText("11:00")).toBeInTheDocument();
      expect(screen.getByText("Wed, 4 Nov 2026")).toBeInTheDocument();
      expect(panel().querySelectorAll("p")).toHaveLength(1);
      expect(screen.queryByText(/not set/i)).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    });

    it("has no seconds, no long date and no picture of a clock face", () => {
      mockApi({});
      const { container } = renderAs();

      expect(screen.queryByText(/11:00:/)).toBeNull();
      expect(screen.queryByText(/Wednesday/)).toBeNull();
      expect(container.querySelector("svg")).toBeNull();
    });

    it("adds one line for the nearest event, and puts every unit in the tooltip instead of on the screen", async () => {
      mockApi({ [HOURS]: [ok([elementary, kinder])] });
      renderAs();

      await vi.waitFor(() => expect(headline()).not.toBeNull());
      expect(headline()).toHaveTextContent("Kindergarten dismissal 12:00, in 1 h");
      expect(panel().querySelectorAll("p")).toHaveLength(2);
      expect(panel()).toHaveAttribute("title", `Kindergarten: ${ClockText.DISMISSAL} 12:00, ${ClockText.IN} 1 h\nElementary: ${ClockText.DISMISSAL} 15:00, ${ClockText.IN} 4 h`);
    });

    it("keeps every unit for a screen reader, in a list that takes no room on the screen", async () => {
      mockApi({ [HOURS]: [ok([elementary, kinder])] });
      renderAs();

      await vi.waitFor(() => expect(headline()).not.toBeNull());
      expect(allUnits()).toEqual([`Kindergarten: ${ClockText.DISMISSAL} 12:00, ${ClockText.IN} 1 h`, `Elementary: ${ClockText.DISMISSAL} 15:00, ${ClockText.IN} 4 h`]);
    });

    it("has no tooltip when there is nothing to say", () => {
      mockApi({});
      renderAs();

      expect(panel()).not.toHaveAttribute("title");
    });

    it("reads the time as a time element", () => {
      mockApi({});
      renderAs();

      expect(screen.getByText("11:00").closest("time")).toHaveAttribute("datetime", "2026-11-04T11:00");
    });
  });

  describe("as time passes", () => {
    it("counts down, and moves to the next unit once one is dismissed", async () => {
      mockApi({ [HOURS]: [ok([elementary, kinder])] });
      renderAs();
      await vi.waitFor(() => expect(headline()).toHaveTextContent("Kindergarten dismissal 12:00, in 1 h"));

      await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
      expect(headline()).toHaveTextContent("Kindergarten dismissal 12:00, in 30 min");
      expect(screen.getByText("11:30")).toBeInTheDocument();

      await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
      expect(headline()).toHaveTextContent("Elementary dismissal 15:00, in 3 h");
    });

    it("loses the line when the last unit is dismissed", async () => {
      mockApi({ [HOURS]: [ok([kinder])] });
      renderAs();
      await vi.waitFor(() => expect(headline()).not.toBeNull());

      await vi.advanceTimersByTimeAsync(60 * 60 * 1000);

      expect(headline()).toBeNull();
      expect(screen.getByText("12:00")).toBeInTheDocument();
    });

    it("stops ticking when it goes away", async () => {
      mockApi({ [HOURS]: [ok([kinder])] });
      const { unmount } = renderAs();
      await vi.waitFor(() => expect(headline()).not.toBeNull());
      expect(vi.getTimerCount()).toBeGreaterThan(0);

      unmount();

      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("no school", () => {
    it("has no line on a holiday, but still tells every unit in the tooltip", async () => {
      holidays.set([holidayItem({ name: "Idul Fitri", start_date: "2026-11-04", end_date: "2026-11-04" })]);
      mockApi({ [HOURS]: [ok([elementary])] });
      renderAs();

      await vi.waitFor(() => expect(allUnits()).toHaveLength(1));
      expect(headline()).toBeNull();
      expect(panel()).toHaveAttribute("title", `Elementary: ${ClockText.NO_SCHOOL_HOLIDAY} Idul Fitri`);
    });

    it("has no line on a weekend", async () => {
      vi.setSystemTime(at("11:00:00", "2026-11-07"));
      mockApi({ [HOURS]: [ok([elementary])] });
      renderAs();

      await vi.waitFor(() => expect(allUnits()).toHaveLength(1));
      expect(headline()).toBeNull();
      expect(allUnits()[0]).toContain(ClockText.NO_SCHOOL_WEEKEND);
    });

    it("follows a dated schedule over the regular one", async () => {
      const dated = schoolHourItem({ id: "5c0d0000-0000-4000-8000-0000000000d1", name: "Ramadan", start_time: "08:00", end_time: "13:00", start_date: "2026-11-01", end_date: "2026-11-30" });
      mockApi({ [HOURS]: [ok([elementary, dated])] });
      renderAs();

      await vi.waitFor(() => expect(headline()).toHaveTextContent("Elementary dismissal 13:00, in 2 h"));
    });
  });

  describe("setting hours up", () => {
    it("gives someone who manages attendance a small icon link when no hours are set, with no sentence", async () => {
      mockApi({ [HOURS]: [ok([])] });
      renderAs([Permission.USE, Permission.ATTENDANCE_MANAGE]);

      const link = await screen.findByRole("link", { name: ClockText.SET_UP });

      expect(link).toHaveAttribute("href", "/school-hours");
      expect(link).toHaveTextContent("");
      expect(link.querySelector("svg")).not.toBeNull();
    });

    it("gives it to nobody else", async () => {
      mockApi({ [HOURS]: [ok([])] });
      renderAs([Permission.USE, Permission.ATTENDANCE_READ]);
      await vi.waitFor(() => expect(schoolHours.loaded).toBe(true));

      expect(screen.queryByRole("link", { name: ClockText.SET_UP })).toBeNull();
    });

    it("takes it away once hours exist", async () => {
      mockApi({ [HOURS]: [ok([elementary])] });
      renderAs([Permission.USE, Permission.ATTENDANCE_MANAGE]);
      await vi.waitFor(() => expect(schoolHours.loaded).toBe(true));

      expect(screen.queryByRole("link", { name: ClockText.SET_UP })).toBeNull();
    });

    it("waits for the hours to load before offering it", () => {
      mockApi({});
      renderAs([Permission.USE, Permission.ATTENDANCE_MANAGE]);

      expect(screen.queryByRole("link", { name: ClockText.SET_UP })).toBeNull();
    });

    it("still shows the time and date when the hours can not be read", async () => {
      mockApi({ [HOURS]: [{ status: 500, body: {} }] });
      renderAs();
      await vi.waitFor(() => expect(schoolHours.loaded).toBe(true));

      expect(screen.getByText("11:00")).toBeInTheDocument();
      expect(screen.getByText("Wed, 4 Nov 2026")).toBeInTheDocument();
    });
  });
});
