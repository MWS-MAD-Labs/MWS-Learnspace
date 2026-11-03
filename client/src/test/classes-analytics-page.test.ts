import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, attendanceOverviewPath } from "#lib/constants/api.ts";
import { ClassAnalyticsText, ClassTableText, ChartText, RecapText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";
import { attendanceOverview, overviewClass, overviewTotals } from "./attendance-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: AnalyticsPage } = await import("../routes/(app)/classes/(overview)/analytics/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const TODAY = "2026-11-02";
const DAY = attendanceOverviewPath(TODAY, TODAY);
const alpha = overviewClass({
  class: { id: CLASS_ID, name: "Grade 1 Alpha", grade_name: "Grade 1" },
  student_count: 3,
  totals: overviewTotals({ PRESENT: 2, NOT_RECORDED: 1 }),
  attendance_rate: 100,
});
const beta = overviewClass({
  class: { id: OTHER_CLASS_ID, name: "Grade 7 Beta", grade_name: "Grade 7" },
  student_count: 4,
  totals: overviewTotals({ PRESENT: 1, SICK: 1, NOT_RECORDED: 2 }),
  attendance_rate: 50,
});
const classes = [
  validClass(),
  validClass({
    id: OTHER_CLASS_ID,
    name: "Grade 7 Beta",
    grade: { id: "d9e00000-0000-4000-8000-000000000007", name: "Grade 7" },
    unit: { id: "b2c40000-0000-4000-8000-000000000007", name: "Secondary" },
  }),
];

const routes = (extra: Parameters<typeof mockApi>[0] = {}) => ({
  [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ id: validClass().academic_year_id })])],
  [ApiPath.CLASSES]: [ok(classes)],
  [DAY]: [ok(attendanceOverview([alpha, beta]))],
  ...extra,
});

const renderAllowed = () => {
  session.user = validMe({ permissions: [Permission.USE, Permission.ATTENDANCE_READ] });
  return render(AnalyticsPage);
};

const table = () => screen.getByRole("table", { name: ClassAnalyticsText.TABLE });

describe("/classes/analytics", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    holidays.reset();
    session.user = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows Day analytics, summary, chart and incomplete accents", async () => {
    mockApi(routes());
    renderAllowed();

    expect(await screen.findByRole("table", { name: ClassAnalyticsText.TABLE })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Period Day/ })).toBeInTheDocument();
    expect(screen.getByText(RecapText.PERIOD_LABEL)).toHaveClass("hidden");
    expect(document.getElementById("analytics-grade-label")).toHaveClass("hidden");
    expect(document.getElementById("analytics-unit-label")).toHaveClass("hidden");
    expect(screen.getByRole("heading", { name: ClassAnalyticsText.SUMMARY })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: ChartText.COMPARISON_TITLE })).toBeInTheDocument();
    expect(within(table()).queryByRole("link", { name: "Grade 1 Alpha" })).toBeNull();
    expect(within(table()).getByText("Grade 1 Alpha")).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(screen.getByRole("heading", { name: ChartText.COMPARISON_TITLE }).closest("section")).toHaveTextContent("66.7%"),
    );
    await vi.waitFor(() =>
      expect(within(table()).getAllByRole("row").slice(1).every((row) => row.classList.contains("needs-attendance"))).toBe(true),
    );
  });

  it("starts on the last school day when today is a holiday, and steps over the holiday with the arrows", async () => {
    holidays.set([holidayItem({ start_date: TODAY, end_date: TODAY })]);
    const friday = attendanceOverviewPath("2026-10-30", "2026-10-30");
    const thursday = attendanceOverviewPath("2026-10-29", "2026-10-29");
    const fetch = mockApi(routes({ [friday]: [ok(attendanceOverview([alpha]))], [thursday]: [ok(attendanceOverview([beta]))] }));
    renderAllowed();

    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });
    const asked = () => fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.includes("/overview"));
    expect(asked()).toEqual([friday]);
    expect(screen.getByRole("button", { name: RecapText.NEXT })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: RecapText.PREVIOUS }));

    await vi.waitFor(() => expect(asked().at(-1)).toBe(thursday));
  });

  it("filters unit and updates table, chart and summary together", async () => {
    mockApi(routes());
    renderAllowed();
    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });

    await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.UNIT} ${ClassTableText.ALL_UNITS}` }));
    await userEvent.click(screen.getByRole("option", { name: "Secondary" }));

    expect(within(table()).queryByText("Grade 1 Alpha")).toBeNull();
    expect(within(table()).getByText("Grade 7 Beta")).toBeInTheDocument();
    expect(document.querySelectorAll(".bars li")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: ClassAnalyticsText.SUMMARY }).closest("section")).toHaveTextContent("Recording Coverage50%");
    expect(screen.getByRole("heading", { name: ChartText.COMPARISON_TITLE }).closest("section")).toHaveTextContent("Grade 7 Beta 50%");
  });

  it("filters by grade on its own, and by grade inside a unit", async () => {
    const gammaId = "7c1e0000-0000-4000-8000-000000000003";
    const gamma = overviewClass({
      class: { id: gammaId, name: "Grade 2 Gamma", grade_name: "Grade 2" },
      student_count: 2,
      totals: overviewTotals({ PRESENT: 2 }),
      attendance_rate: 100,
    });
    // Same unit as Alpha, a different grade.
    const withGamma = [...classes, validClass({ id: gammaId, name: "Grade 2 Gamma", grade: { id: "d9e00000-0000-4000-8000-000000000002", name: "Grade 2" } })];
    mockApi(routes({ [ApiPath.CLASSES]: [ok(withGamma)], [DAY]: [ok(attendanceOverview([alpha, beta, gamma]))] }));
    renderAllowed();
    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });
    const names = () => within(table()).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]!.textContent?.trim());

    await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.UNIT} ${ClassTableText.ALL_UNITS}` }));
    await userEvent.click(screen.getByRole("option", { name: "Elementary" }));
    expect(names()).toEqual(["Grade 1 Alpha", "Grade 2 Gamma"]);

    await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.GRADE} ${ClassTableText.ALL_GRADES}` }));
    await userEvent.click(screen.getByRole("option", { name: "Grade 2" }));
    expect(names()).toEqual(["Grade 2 Gamma"]);
  });

  it("marks incomplete classes only when a single day is shown", async () => {
    const month = attendanceOverviewPath("2026-11-01", TODAY);
    mockApi(routes({ [month]: [ok(attendanceOverview([alpha, beta], { from: "2026-11-01", to: TODAY }))] }));
    renderAllowed();
    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });
    await vi.waitFor(() => expect(within(table()).getAllByRole("row").slice(1).some((row) => row.classList.contains("needs-attendance"))).toBe(true));

    await userEvent.click(screen.getByRole("button", { name: /Period Day/ }));
    await userEvent.click(screen.getByRole("option", { name: RecapText.MONTH }));

    await vi.waitFor(() => expect(screen.getByRole("button", { name: /Period Month/ })).toBeInTheDocument());
    expect(within(table()).getAllByRole("row").slice(1).some((row) => row.classList.contains("needs-attendance"))).toBe(false);
  });

  it("keeps class names as plain text for a non-Day period", async () => {
    const month = attendanceOverviewPath("2026-11-01", TODAY);
    mockApi(routes({ [month]: [ok(attendanceOverview([alpha, beta], { from: "2026-11-01", to: TODAY }))] }));
    renderAllowed();
    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });

    await userEvent.click(screen.getByRole("button", { name: /Period Day/ }));
    await userEvent.click(screen.getByRole("option", { name: RecapText.MONTH }));

    await vi.waitFor(() => expect(screen.getByRole("button", { name: /Period Month/ })).toBeInTheDocument());
    expect(within(table()).queryByRole("link", { name: "Grade 1 Alpha" })).toBeNull();
  });

  it("tries again after a failed overview", async () => {
    mockApi(routes({ [DAY]: [{ status: 503 }, ok(attendanceOverview([alpha, beta]))] }));
    renderAllowed();

    await userEvent.click(await screen.findByRole("button", { name: "Try Again" }));
    expect(await screen.findByRole("table", { name: ClassAnalyticsText.TABLE })).toBeInTheDocument();
  });

  it("keeps the newest period when an older answer arrives late", async () => {
    const month = attendanceOverviewPath("2026-11-01", TODAY);
    const pending = new Map<string, ((response: Response) => void)[]>();
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith(ApiPath.ACADEMIC_YEARS)) return Promise.resolve(json({ data: [validAcademicYear({ id: validClass().academic_year_id })] }));
        if (url.endsWith(ApiPath.CLASSES)) return Promise.resolve(json({ data: classes }));
        return new Promise<Response>((resolve) => pending.set(url, [...(pending.get(url) ?? []), resolve]));
      }),
    );
    renderAllowed();
    await vi.waitFor(() => expect(pending.has(DAY)).toBe(true));
    pending.get(DAY)![0]!(json({ data: attendanceOverview([alpha]) }));
    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });

    await userEvent.click(screen.getByRole("button", { name: /Period Day/ }));
    await userEvent.click(screen.getByRole("option", { name: RecapText.MONTH }));
    await vi.waitFor(() => expect(pending.has(month)).toBe(true));
    await userEvent.click(screen.getByRole("button", { name: /Period Month/ }));
    await userEvent.click(screen.getByRole("option", { name: RecapText.DAY }));
    await vi.waitFor(() => expect(pending.get(DAY)).toHaveLength(2));
    pending.get(DAY)![1]!(json({ data: attendanceOverview([alpha]) }));
    await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });
    pending.get(month)![0]!(json({ data: attendanceOverview([beta], { from: "2026-11-01", to: TODAY }) }));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(within(table()).getByText("Grade 1 Alpha")).toBeInTheDocument();
  });

  it("denies direct access without attendance read", async () => {
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(AnalyticsPage);

    expect(screen.getByText("You do not teach this class.")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
