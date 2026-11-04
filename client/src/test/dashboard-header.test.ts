import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { ClockText, DashboardText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: DashboardHeader } = await import("#lib/components/dashboard/DashboardHeader.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { schoolHours } = await import("#lib/stores/school-hours.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const renderFor = (overrides: Parameters<typeof validMe>[0]) => {
  const user = validMe(overrides);
  session.user = user;
  return render(DashboardHeader, { user });
};

describe("DashboardHeader", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date("2026-11-04T11:00:00+07:00"));
    holidays.set([]);
    mockApi({ [ApiPath.SCHOOL_HOURS]: [ok([])] });
  });

  afterEach(() => {
    session.user = null;
    schoolHours.reset();
    holidays.reset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("greets the person by name", () => {
    renderFor({ full_name: "Ana Putri" });

    expect(screen.getByText(`${DashboardText.GREETING}, Ana Putri`)).toBeInTheDocument();
  });

  it("shows the role as a badge, once, named by Central", () => {
    const { container } = renderFor({ role: "SUPER_ADMIN", permissions: [Permission.USE, Permission.SCOPE_ORGANIZATION] });

    expect(container.querySelectorAll(".role-badge")).toHaveLength(1);
    expect(screen.getByText("Super Admin").closest(".role-badge")).toHaveClass("primary");
  });

  it.each([
    [[Permission.USE, Permission.ATTENDANCE_MANAGE], "warning"],
    [[Permission.USE, Permission.ATTENDANCE_RECORD], "success"],
    [[Permission.USE, Permission.ATTENDANCE_READ], "info"],
    [[Permission.USE], "neutral"],
  ])("colours the badge by what %j allows, whatever the role is called", (permissions, tone) => {
    renderFor({ role: "Teacher Of Something", permissions });

    expect(screen.getByText("Teacher Of Something").closest(".role-badge")).toHaveClass(tone);
  });

  it("has a compact digital clock under the badge, without seconds or a long date", () => {
    const { container } = renderFor({});

    expect(screen.getByRole("region", { name: ClockText.LABEL })).toBeInTheDocument();
    expect(screen.getByText("11:00").closest("time")).not.toBeNull();
    expect(screen.getByText("Wed, 4 Nov 2026")).toBeInTheDocument();
    expect(container.querySelector("svg")).toBeNull();
    expect(screen.queryByText("11:00:00")).toBeNull();
    expect(screen.queryByText(/Wednesday/)).toBeNull();
  });

  it("puts the badge before the clock", () => {
    const { container } = renderFor({ role: "TEACHER" });

    const side = container.querySelector(".header-side")!;
    expect([...side.children].map((child) => (child.classList.contains("role-badge") ? "badge" : child.classList.contains("clock") ? "clock" : "other"))).toEqual(["badge", "clock"]);
  });
});
