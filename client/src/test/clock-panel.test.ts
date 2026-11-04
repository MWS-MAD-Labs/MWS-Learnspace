import { render, screen, within } from "@testing-library/svelte";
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
const lines = () => within(screen.getByRole("list", { name: ClockText.UNITS })).getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim());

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

  it("shows the date, and a line for each unit with the nearest event first", async () => {
    mockApi({ [HOURS]: [ok([elementary, kinder])] });
    renderAs();

    await vi.waitFor(() => expect(lines()).toHaveLength(2));
    expect(screen.getByText("Wednesday, 4 November 2026")).toBeInTheDocument();
    expect(lines()).toEqual([`Kindergarten ${ClockText.DISMISSAL} 12:00, ${ClockText.IN} 1 h`, `Elementary ${ClockText.DISMISSAL} 15:00, ${ClockText.IN} 4 h`]);
  });

  it("names the clock with the time and the date", async () => {
    mockApi({ [HOURS]: [ok([elementary])] });
    renderAs();

    expect(screen.getByRole("img")).toHaveAccessibleName("11:00, Wednesday, 4 November 2026");
  });

  it("draws an arc and a coloured dot for each unit, the same colour for the same unit", async () => {
    const { container } = renderAs();
    mockApi({ [HOURS]: [ok([elementary, kinder])] });
    await schoolHours.reload();

    await vi.waitFor(() => expect(container.querySelectorAll(".arc")).toHaveLength(2));
    const dotTones = [...container.querySelectorAll(".unit")].map((item) => [item.querySelector(".name")!.textContent, item.querySelector(".dot")!.className.match(/tone-\d/)![0]]);
    expect(Object.fromEntries(dotTones)).toEqual({ Elementary: "tone-0", Kindergarten: "tone-1" });
    const arcs = [...container.querySelectorAll(".arc")];
    expect([arcs.some((arc) => arc.classList.contains("tone-0")), arcs.some((arc) => arc.classList.contains("tone-1"))]).toEqual([true, true]);
  });

  it("counts down as the clock ticks, and moves a unit to dismissed at its dismissal minute", async () => {
    mockApi({ [HOURS]: [ok([kinder])] });
    renderAs();
    await vi.waitFor(() => expect(lines()).toHaveLength(1));
    expect(lines()[0]).toContain(`${ClockText.IN} 1 h`);

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(lines()[0]).toContain(`${ClockText.IN} 30 min`);

    await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
    expect(lines()[0]).toContain(`${ClockText.DISMISSED} 12:00`);
  });

  it("stops ticking when it goes away", async () => {
    mockApi({ [HOURS]: [ok([kinder])] });
    const { unmount } = renderAs();
    await vi.waitFor(() => expect(lines()).toHaveLength(1));
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("says why there is no school on a holiday, and on a weekend", async () => {
    holidays.set([holidayItem({ name: "Idul Fitri", start_date: "2026-11-04", end_date: "2026-11-04" })]);
    mockApi({ [HOURS]: [ok([elementary])] });
    renderAs();
    await vi.waitFor(() => expect(lines()).toHaveLength(1));
    expect(lines()[0]).toContain(`${ClockText.NO_SCHOOL_HOLIDAY} Idul Fitri`);

    vi.setSystemTime(at("11:00:00", "2026-11-07"));
    await vi.advanceTimersByTimeAsync(1000);
    expect(lines()[0]).toContain(ClockText.NO_SCHOOL_WEEKEND);
  });

  it("follows a dated schedule over the regular one", async () => {
    const dated = schoolHourItem({ id: "5c0d0000-0000-4000-8000-0000000000d1", name: "Ramadan", start_time: "08:00", end_time: "13:00", start_date: "2026-11-01", end_date: "2026-11-30" });
    mockApi({ [HOURS]: [ok([elementary, dated])] });
    renderAs();

    await vi.waitFor(() => expect(lines()).toHaveLength(1));
    expect(lines()[0]).toContain(`${ClockText.DISMISSAL} 13:00, ${ClockText.IN} 2 h`);
  });

  it("says school hours are not set, and offers a way to set them only to someone who manages", async () => {
    mockApi({ [HOURS]: [ok([])] });
    const first = renderAs([Permission.USE, Permission.ATTENDANCE_MANAGE]);

    expect(await screen.findByText(ClockText.NOT_SET)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: ClockText.SET_UP })).toHaveAttribute("href", "/school-hours");
    first.unmount();
    schoolHours.reset();

    mockApi({ [HOURS]: [ok([])] });
    renderAs();
    expect(await screen.findByText(ClockText.NOT_SET)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: ClockText.SET_UP })).toBeNull();
  });

  it("says nothing about school hours until they have loaded", () => {
    mockApi({});
    renderAs();

    expect(screen.queryByText(ClockText.NOT_SET)).toBeNull();
    expect(screen.queryByRole("list", { name: ClockText.UNITS })).toBeNull();
  });

  it("still shows the clock and the date when the school hours can not be read", async () => {
    mockApi({ [HOURS]: [{ status: 500, body: {} }] });
    renderAs();

    expect(await screen.findByText(ClockText.NOT_SET)).toBeInTheDocument();
    expect(screen.getByText("Wednesday, 4 November 2026")).toBeInTheDocument();
    expect(screen.getByRole("img")).toBeInTheDocument();
  });
});
