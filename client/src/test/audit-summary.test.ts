import { render, screen, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, attendanceOverviewPath } from "#lib/constants/api.ts";
import { AuditSummaryText, ObservationSummaryText, SchoolSummaryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { attendanceOverview } from "./attendance-fixtures.ts";
import { observationSummary } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HomePage } = await import("../routes/(app)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");
const TODAY = "2026-11-02";
const audit = {
  attendance: [{ week_start: TODAY, submitted: 4, corrected: 1 }],
  observations: [{ week_start: TODAY, assigned: 2, draft_saved: 3, completed: 1, cancelled: 0, viewed: 2 }],
};
const requested = (fetch: ReturnType<typeof vi.fn>, path: string) => fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.endsWith(path));

describe("audit summary on the Dashboard", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
    holidays.set([]);
  });
  afterEach(() => {
    session.user = null;
    holidays.reset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows only audit trends to an auditor", async () => {
    const fetch = mockApi({ [ApiPath.AUDIT_SUMMARY]: [ok(audit)] });
    session.user = validMe({ permissions: [Permission.USE, Permission.AUDIT_READ] });
    render(HomePage);

    const list = await screen.findByRole("list", { name: AuditSummaryText.ACTIVITY_LIST });
    const rows = within(list).getAllByRole("listitem").map((row) => row.textContent?.replace(/\s+/g, " ").trim());
    expect(rows).toEqual([`${AuditSummaryText.ATTENDANCE_SUBMITTED}4`, `${AuditSummaryText.OBSERVATIONS_VIEWED}2`, `${AuditSummaryText.OBSERVATIONS_ASSIGNED}2`, `${AuditSummaryText.ATTENDANCE_CORRECTED}1`]);
    expect(screen.queryByText(SchoolSummaryText.TITLE)).toBeNull();
    expect(screen.queryByText(ObservationSummaryText.TITLE)).toBeNull();
    expect(requested(fetch, ApiPath.AUDIT_SUMMARY)).toHaveLength(1);
    expect(fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.includes("attendance/overview"))).toEqual([]);
  });

  it("shows every aggregate to a Super Admin without operational lists", async () => {
    const overviewPath = attendanceOverviewPath(TODAY, TODAY);
    mockApi({
      [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])],
      [ApiPath.CLASSES]: [ok([])],
      [overviewPath]: [ok(attendanceOverview([], { from: TODAY, to: TODAY, school_days: 1, daily: [] }))],
      [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary())],
      [ApiPath.AUDIT_SUMMARY]: [ok(audit)],
    });
    session.user = validMe({ permissions: Object.values(Permission) });
    render(HomePage);

    expect(await screen.findByText(AuditSummaryText.TITLE)).toBeInTheDocument();
    expect(await screen.findByText(ObservationSummaryText.TITLE)).toBeInTheDocument();
    expect(await screen.findByText(SchoolSummaryText.TITLE)).toBeInTheDocument();
  });
});
