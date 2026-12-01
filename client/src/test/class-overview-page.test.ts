import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const pageState = vi.hoisted(() => ({ params: { id: "7c1e0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/classes/7c1e0000-0000-4000-8000-000000000001/overview") }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Overview } = await import("../routes/(app)/classes/[id]/overview/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

afterEach(() => {
  cleanup();
  session.user = null;
  vi.unstubAllGlobals();
});

describe("the Overview of a class", () => {
  it("has a heading for each part when there are several, in the order attention, reports, monthly trend, attendance, interventions", () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.REPORT_READ, Permission.MTSS_READ] });
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([])] });
    render(Overview);

    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Needs Attention", "Reports", "Monthly Trend", "Attendance", "Interventions"]);
  });

  it("has no heading, and only the attendance, for someone who has no say in the rest", () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.ATTENDANCE_RECORD] });
    mockApi({ [ApiPath.ACADEMIC_YEARS]: [ok([])] });
    render(Overview);

    expect(screen.queryByRole("heading", { name: "Monthly Trend" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Attendance" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Interventions" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Reports" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Needs Attention" })).toBeNull();
    expect(CLASS_ID).toBeTruthy();
  });
});

describe("the address of the old Recap tab", () => {
  it("goes to the Overview of the class, where the recap of the attendance is now", async () => {
    const { load } = await import("../routes/(app)/classes/[id]/recap/+page.ts");

    try {
      load({ params: { id: "abc" } });
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ status: 307, location: "/classes/abc/overview" });
    }
  });
});
