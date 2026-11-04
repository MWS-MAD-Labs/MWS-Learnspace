import { render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { DashboardText } from "#lib/constants/copy.ts";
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

  it("has the school clock next to the badge, instead of a plain date and time", () => {
    const { container } = renderFor({});

    expect(screen.getByRole("img")).toHaveAccessibleName("11:00, Wednesday, 4 November 2026");
    expect(container.querySelector("time")).toBeNull();
    expect(screen.queryByText("11:00:00")).toBeNull();
  });
});
