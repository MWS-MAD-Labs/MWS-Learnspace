import { render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepOverviewPath } from "#lib/constants/api.ts";
import { IepOverviewText } from "#lib/constants/copy.ts";
import { reportRows, scorePoints, overviewTiles, workQueueRows } from "#lib/utils/iep-overview.ts";
import type { IepOverview } from "#lib/validation/iep.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

const { default: Overview } = await import("#lib/components/iep/IepOverview.svelte");

const STUDENT = "7a000000-0000-4000-8000-0000000000b1";
const data = (over: Partial<IepOverview> = {}): IepOverview => ({
  period: { start: "2026-07-13", end: "2026-12-18" },
  students: 3,
  goals: { active: 5, achieved: 2 },
  weeks: { submitted: 6, expected: 8 },
  reports: [{ report_type: "WEEKLY" as never, status: "APPROVED" as never, count: 4 }],
  trend: [],
  distribution: [1, 2, 3, 4, 5].map((score) => ({ score, count: score === 3 ? 7 : 0 })),
  attention: [{ student: { id: STUDENT, full_name: "Alya Putri" }, reasons: ["PLAN_NOT_READY" as never, "REPORT_WAITING" as never] }],
  ...over,
});

describe("the overview of all the students", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("turns the numbers into tiles, score columns and a bar for each kind of report that has any", () => {
    expect(overviewTiles(data()).map((tile) => tile.value)).toEqual(["3", "5", "2", "6/8 (75%)"]);
    expect(scorePoints(data()).map((point) => point.value)).toEqual([0, 0, 7, 0, 0]);
    expect(reportRows(data()).map((row) => row.label)).toEqual(["Weekly"]);
    expect(overviewTiles(data({ weeks: { submitted: 0, expected: 0 } }))[3]!.value).toBe("-");
    expect(workQueueRows(data()).map((row) => row.reasons)).toEqual([["REPORT_WAITING"]]);
  });

  it("shows the tiles and only actionable work in the queue", async () => {
    mockApi({ [iepOverviewPath()]: [ok(data())] });
    render(Overview);

    expect(await screen.findByText("Active Goals")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Alya Putri" })).toHaveAttribute("href", `/iep/students/${STUDENT}`);
    expect(screen.queryByText("The plan is still a draft")).toBeNull();
    expect(screen.getByText("A report waits for review")).toBeInTheDocument();
  });

  it("shows an empty queue when the only remaining item is a draft plan", async () => {
    mockApi({ [iepOverviewPath()]: [ok(data({ attention: [{ student: { id: STUDENT, full_name: "Alya Putri" }, reasons: ["PLAN_NOT_READY" as never] }] }))] });
    render(Overview);

    expect(await screen.findByText(IepOverviewText.WORK_QUEUE_NONE)).toBeInTheDocument();
  });

  it("says there is nothing to chart yet instead of drawing an empty chart", async () => {
    mockApi({ [iepOverviewPath()]: [ok(data({ reports: [], distribution: [1, 2, 3, 4, 5].map((score) => ({ score, count: 0 })) }))] });
    render(Overview);

    expect(await screen.findByText("No scores have been given yet in this period.")).toBeInTheDocument();
    expect(screen.getByText("No reports have been made yet in this period.")).toBeInTheDocument();
  });

  it("says so when there is no student with a plan", async () => {
    mockApi({ [iepOverviewPath()]: [ok(data({ students: 0, attention: [] }))] });
    render(Overview);

    expect(await screen.findByText("No students with a plan in this period yet.")).toBeInTheDocument();
  });
});
