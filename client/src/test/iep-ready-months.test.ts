import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import IepReadyMonths from "#lib/components/iep/IepReadyMonths.svelte";
import { IepJourneyText } from "#lib/constants/copy.ts";
import { IepPlanStatus } from "#lib/constants/iep.ts";
import { READY_MONTHS_SHOWN, readyMonths } from "#lib/utils/iep-months.ts";
import type { IepPlanItem } from "#lib/validation/iep.ts";

// A month as one plan whose first week starts on `firstWeek`, which may come after the first day of the plan.
const plan = (id: string, month: string, firstWeek: string, status: IepPlanStatus = IepPlanStatus.READY, over: Partial<IepPlanItem> = {}): IepPlanItem =>
  ({ id, period_start: `${month}-01`, period_end: `${month}-28`, weeks: 4, copied_from_id: null, month, week_number: 1, days: 28, closing: [], plan_status: status, goal_count: 1, evidence_state: "NOT_STARTED", report: null, units: [{ week_starting: firstWeek, week_number: 1, evidence_state: "NOT_STARTED", report: null }], ...over }) as IepPlanItem;

const ROUTE = "/iep/students/s1/weekly";
const months = (count: number) => Array.from({ length: count }, (_, index) => plan(`m${index}`, `2026-${String(index + 1).padStart(2, "0")}`, `2026-${String(index + 1).padStart(2, "0")}-02`));

afterEach(cleanup);

describe("the months with a ready plan", () => {
  it("lists the ready ones newest first, without the month looked at, each leading to the first week of the month on the page that was open", () => {
    const list = readyMonths([plan("a", "2026-07", "2026-07-02"), plan("b", "2026-11", "2026-11-03"), plan("c", "2026-09", "2026-09-01", IepPlanStatus.DRAFT), plan("d", "2026-10", "2026-10-05")], ROUTE, "d");

    expect(list.map((month) => month.id)).toEqual(["b", "a"]);
    expect(list[0]!.href).toBe(`${ROUTE}?week=2026-11-03`);
    expect([list[0]!.name, list[0]!.year]).toEqual(["November", "2026"]);
  });

  it("shows a card for each month with the name and the year only, as a link", () => {
    render(IepReadyMonths, { plans: [plan("b", "2026-11", "2026-11-03")], route: ROUTE });

    const nav = within(screen.getByRole("navigation", { name: IepJourneyText.OTHER_MONTHS }));
    const card = nav.getByRole("link", { name: "November 2026" });
    expect(card).toHaveAttribute("href", `${ROUTE}?week=2026-11-03`);
    expect(nav.queryByRole("button")).toBeNull();
  });

  it("asks the page to move to the first week of the month when a card is pressed, and leaves a link that is opened in a tab alone", async () => {
    const onpick = vi.fn();
    render(IepReadyMonths, { plans: [plan("b", "2026-11", "2026-11-03")], route: ROUTE, onpick });
    const card = screen.getByRole("link", { name: "November 2026" });

    await userEvent.click(card);
    expect(onpick).toHaveBeenCalledWith("2026-11-03");
    onpick.mockClear();
    await fireEvent.click(card, { ctrlKey: true });
    expect(onpick).not.toHaveBeenCalled();
  });

  it("shows six months and keeps the rest behind Show All, which Show Fewer closes again", async () => {
    render(IepReadyMonths, { plans: months(9), route: ROUTE });

    expect(screen.getAllByRole("link")).toHaveLength(READY_MONTHS_SHOWN);
    // The newest are the ones shown.
    expect(screen.getAllByRole("link")[0]).toHaveTextContent("September 2026");
    await userEvent.click(screen.getByRole("button", { name: `${IepJourneyText.SHOW_ALL} (9)` }));
    expect(screen.getAllByRole("link")).toHaveLength(9);
    expect(screen.getByRole("button", { name: IepJourneyText.SHOW_FEWER })).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: IepJourneyText.SHOW_FEWER }));
    expect(screen.getAllByRole("link")).toHaveLength(READY_MONTHS_SHOWN);
  });

  it("shows nothing when no other month is ready", () => {
    render(IepReadyMonths, { plans: [plan("a", "2026-07", "2026-07-02", IepPlanStatus.DRAFT)], route: ROUTE });

    expect(screen.queryByRole("navigation")).toBeNull();
  });
});
