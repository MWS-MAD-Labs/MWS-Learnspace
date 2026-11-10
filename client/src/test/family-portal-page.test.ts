import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { ClassText, FamilyPortalText } from "#lib/constants/copy.ts";
import { PortalDay } from "#lib/constants/guardian-portal.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { portalFixture } from "./guardian-portal-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: FamilyPortalPage } = await import("../routes/(app)/family-portal/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const PATH = ApiPath.GUARDIAN_PORTAL;
const READ = [Permission.USE, Permission.GUARDIAN_READ];
const MANAGE = [...READ, Permission.GUARDIAN_MANAGE];
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));

const open = async (permissions: string[] = MANAGE, routes: Record<string, ReturnType<typeof ok>[]> = { [PATH]: [ok(portalFixture())] }) => {
  const fetch = mockApi(routes);
  session.user = validMe({ permissions });
  render(FamilyPortalPage);
  await screen.findByText(FamilyPortalText.INTRO);
  return fetch;
};

afterEach(() => {
  session.user = null;
  toast.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("/family-portal", () => {
  it("shows a manager the setting in a form, with Save off until something changes", async () => {
    await open();

    expect(screen.getByLabelText(FamilyPortalText.OPENS_LABEL)).toHaveValue("06:00");
    expect(screen.getByLabelText(FamilyPortalText.CLOSES_LABEL)).toHaveValue("21:00");
    expect(screen.getByLabelText(FamilyPortalText.REPORT_DAYS_LABEL)).toHaveValue(30);
    expect(screen.getByLabelText(FamilyPortalText.SESSION_LABEL)).toHaveValue(12);
    expect(screen.getByRole("checkbox", { name: "Saturday" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Sunday" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: FamilyPortalText.SAVE })).toBeDisabled();
    expect(screen.getByText(FamilyPortalText.NEVER_CHANGED)).toBeInTheDocument();
  });

  it("saves what was changed, the days in the order of the week, and shows who saved it", async () => {
    const saved = portalFixture({ close_time: "20:00", days: [PortalDay.MONDAY, PortalDay.SUNDAY], updated_by: "sari@school.id" });
    const fetch = await open(MANAGE, { [PATH]: [ok(portalFixture()), ok(saved)] });

    await fireEvent.input(screen.getByLabelText(FamilyPortalText.CLOSES_LABEL), { target: { value: "20:00" } });
    await userEvent.click(screen.getByRole("checkbox", { name: "Sunday" }));
    for (const day of ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]) await userEvent.click(screen.getByRole("checkbox", { name: day }));
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(calls(fetch, "PUT")[0]!)).toEqual({ is_open: true, open_time: "06:00", close_time: "20:00", days: [PortalDay.MONDAY, PortalDay.SUNDAY], report_days: 30, session_hours: 12 });
    expect(toast.items.map((item) => item.message)).toContain(FamilyPortalText.SAVED);
    expect(await screen.findByText(/Last changed by sari@school.id/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FamilyPortalText.SAVE })).toBeDisabled();
  });

  it("sends no limit as null, and turns the number off while there is none", async () => {
    const fetch = await open(MANAGE, { [PATH]: [ok(portalFixture()), ok(portalFixture({ report_days: null }))] });

    await userEvent.click(screen.getByRole("checkbox", { name: FamilyPortalText.NO_LIMIT }));
    expect(screen.getByLabelText(FamilyPortalText.REPORT_DAYS_LABEL)).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(calls(fetch, "PUT")[0]!).report_days).toBeNull();
  });

  it("says what is wrong once a field was touched, and keeps Save off", async () => {
    await open();

    await fireEvent.input(screen.getByLabelText(FamilyPortalText.CLOSES_LABEL), { target: { value: "05:00" } });
    await fireEvent.input(screen.getByLabelText(FamilyPortalText.SESSION_LABEL), { target: { value: "0" } });
    await userEvent.click(screen.getByRole("checkbox", { name: "Saturday" }));
    for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) await userEvent.click(screen.getByRole("checkbox", { name: day }));

    expect(screen.getByText(FamilyPortalText.TIME_ORDER)).toBeInTheDocument();
    expect(screen.getByText(FamilyPortalText.SESSION_INVALID)).toBeInTheDocument();
    expect(screen.getByText(FamilyPortalText.DAYS_REQUIRED)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: FamilyPortalText.SAVE })).toBeDisabled();
  });

  it("keeps a number to three digits", async () => {
    await open();

    await fireEvent.input(screen.getByLabelText(FamilyPortalText.SESSION_LABEL), { target: { value: "12345" } });

    expect(screen.getByLabelText(FamilyPortalText.SESSION_LABEL)).toHaveValue(123);
  });

  it("shows what the server refused", async () => {
    await open(MANAGE, { [PATH]: [ok(portalFixture()), { status: 400, body: { errors: "The portal must open before it closes" } }] });

    await fireEvent.input(screen.getByLabelText(FamilyPortalText.SESSION_LABEL), { target: { value: "24" } });
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.SAVE }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The portal must open before it closes");
  });

  it("shows someone who may only look the setting in words, without a form or a button", async () => {
    await open(READ);

    expect(screen.getByText("Monday, Tuesday, Wednesday, Thursday, Friday, Saturday")).toBeInTheDocument();
    expect(screen.getByText(FamilyPortalText.READ_ONLY)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: FamilyPortalText.SAVE })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("is closed to someone with no right to see it, and asks the server for nothing", async () => {
    session.user = validMe({ permissions: [Permission.USE] });
    const fetch = mockApi({});
    render(FamilyPortalPage);

    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers to try again after a failure", async () => {
    const fetch = await openFailing();

    await userEvent.click(await screen.findByRole("button", { name: /try again/i }));

    await vi.waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(1));
  });
});

async function openFailing() {
  const fetch = mockApi({ [PATH]: [{ status: 500, body: { errors: "x" } }, ok(portalFixture())] });
  session.user = validMe({ permissions: MANAGE });
  render(FamilyPortalPage);
  return fetch;
}
