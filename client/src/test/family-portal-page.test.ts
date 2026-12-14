import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, guardianPortalPeriodPath } from "#lib/constants/api.ts";
import { ClassText, FamilyPortalText } from "#lib/constants/copy.ts";
import { GuardianAccessMode, PortalPeriodState } from "#lib/constants/guardian-portal.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { OTHER_PERIOD_ID, PERIOD_ID, periodFixture, portalFixture } from "./guardian-portal-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: FamilyPortalPage } = await import("../routes/(app)/family-portal/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const PORTAL = ApiPath.GUARDIAN_PORTAL;
const PERIODS = ApiPath.GUARDIAN_PORTAL_PERIODS;
const READ = [Permission.USE, Permission.GUARDIAN_READ];
const MANAGE = [...READ, Permission.GUARDIAN_MANAGE];
const october = periodFixture();
const november = periodFixture({ id: OTHER_PERIOD_ID, name: "Reports for November", opens_on: "2026-11-26", closes_on: "2026-11-30", fill_deadline: "2026-11-24", state: PortalPeriodState.UPCOMING });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse(String((call[1] as RequestInit).body));
const dialog = () => screen.getByRole("dialog");
const type = (label: string, value: string) => fireEvent.input(within(dialog()).getByLabelText(label), { target: { value } });

const open = async (permissions: string[] = MANAGE, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
  const fetch = mockApi({ [PORTAL]: [ok(portalFixture())], [PERIODS]: [ok([november, october])], ...routes });
  session.user = validMe({ permissions });
  render(FamilyPortalPage);
  await screen.findByRole("heading", { name: FamilyPortalText.OPENING_HEADING });
  return fetch;
};

afterEach(() => {
  session.user = null;
  toast.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("/family-portal", () => {
  it("shows the switch with how it is set, the two choices, and the periods newest first", async () => {
    await open();

    expect(screen.getByRole("switch", { name: FamilyPortalText.PORTAL_LABEL })).toBeChecked();
    expect(screen.getByText(FamilyPortalText.ON)).toBeInTheDocument();
    expect(screen.getByText(FamilyPortalText.PORTAL_ABOUT)).toBeInTheDocument();
    expect(screen.getByText(/^Closed · Reports for November opens Thu, 26 Nov 2026$/)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Reports for October/ })).toHaveClass("past");
    expect(screen.getByRole("button", { name: new RegExp(`^${FamilyPortalText.SESSION_LABEL}`) })).toHaveTextContent("12 hours");
    expect(screen.getByRole("button", { name: new RegExp(`^${FamilyPortalText.READING_LABEL}`) })).toHaveTextContent("30 days");
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()).slice(0, 5))).toEqual([
      ["Reports for November", "Thu, 26 Nov 2026", "Mon, 30 Nov 2026", "Tue, 24 Nov 2026", "Upcoming"],
      ["Reports for October", "Mon, 26 Oct 2026", "Fri, 30 Oct 2026", "Sat, 24 Oct 2026", "Closed"],
    ]);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("closes the portal only after asking, and saves the switch at once", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = await open(MANAGE, { [PORTAL]: [ok(portalFixture()), ok(portalFixture({ is_open: false }))] });

    await userEvent.click(screen.getByRole("switch", { name: FamilyPortalText.PORTAL_LABEL }));
    expect(calls(fetch, "PUT")).toHaveLength(0);
    await userEvent.click(screen.getByRole("switch", { name: FamilyPortalText.PORTAL_LABEL }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(ask).toHaveBeenCalledTimes(2);
    expect(bodyOf(calls(fetch, "PUT")[0]!)).toEqual({ is_open: false, access_mode: GuardianAccessMode.PERIODS, report_days: 30, session_hours: 12 });
    await vi.waitFor(() => expect(screen.getByRole("switch", { name: FamilyPortalText.PORTAL_LABEL })).not.toBeChecked());
    expect(toast.items.map((item) => item.message)).toContain(FamilyPortalText.SAVED);
  });

  it("hides the periods of a portal that is always open, and says families read a report as soon as it is sent", async () => {
    await open(MANAGE, { [PORTAL]: [ok(portalFixture({ access_mode: GuardianAccessMode.ALWAYS }))] });

    expect(screen.getByRole("radio", { name: FamilyPortalText.MODE_ALWAYS })).toBeChecked();
    expect(screen.getByText(FamilyPortalText.MODE_ALWAYS_ABOUT)).toBeInTheDocument();
    expect(screen.getByText(/^Open$/)).toBeInTheDocument();
    expect(screen.queryByText(FamilyPortalText.PERIODS_HEADING)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("asks before choosing periods, and goes back to always open without asking", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = await open(MANAGE, { [PORTAL]: [ok(portalFixture({ access_mode: GuardianAccessMode.ALWAYS })), ok(portalFixture()), ok(portalFixture({ access_mode: GuardianAccessMode.ALWAYS }))] });

    await userEvent.click(screen.getByRole("radio", { name: FamilyPortalText.MODE_PERIODS }));
    expect(calls(fetch, "PUT")).toHaveLength(0);
    await userEvent.click(screen.getByRole("radio", { name: FamilyPortalText.MODE_PERIODS }));
    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(calls(fetch, "PUT")[0]!).access_mode).toBe(GuardianAccessMode.PERIODS);
    expect(await screen.findByText(FamilyPortalText.PERIODS_HEADING)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: FamilyPortalText.MODE_ALWAYS }));
    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(2));
    expect(bodyOf(calls(fetch, "PUT")[1]!).access_mode).toBe(GuardianAccessMode.ALWAYS);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("opens the portal without asking", async () => {
    const ask = vi.spyOn(confirm, "ask");
    const fetch = await open(MANAGE, { [PORTAL]: [ok(portalFixture({ is_open: false })), ok(portalFixture())] });

    await userEvent.click(screen.getByRole("switch", { name: FamilyPortalText.PORTAL_LABEL }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(ask).not.toHaveBeenCalled();
    expect(bodyOf(calls(fetch, "PUT")[0]!).is_open).toBe(true);
  });

  it("saves a choice of the sign in and the reading period as soon as it is made", async () => {
    const fetch = await open(MANAGE, { [PORTAL]: [ok(portalFixture()), ok(portalFixture({ session_hours: 24 })), ok(portalFixture({ session_hours: 24, report_days: null }))] });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${FamilyPortalText.SESSION_LABEL}`) }));
    await userEvent.click(screen.getByRole("option", { name: "1 day" }));
    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(calls(fetch, "PUT")[0]!)).toEqual({ is_open: true, access_mode: GuardianAccessMode.PERIODS, report_days: 30, session_hours: 24 });

    await userEvent.click(await screen.findByRole("button", { name: new RegExp(`^${FamilyPortalText.READING_LABEL}`) }));
    await userEvent.click(screen.getByRole("option", { name: "No limit" }));
    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(2));
    expect(bodyOf(calls(fetch, "PUT")[1]!)).toEqual({ is_open: true, access_mode: GuardianAccessMode.PERIODS, report_days: null, session_hours: 24 });
  });

  it("adds a period with Save off until it works, and sends the days as typed", async () => {
    const added = periodFixture({ id: "9a1b0000-0000-4000-8000-000000000003", name: "Reports for December", opens_on: "2026-12-14", closes_on: "2026-12-18", fill_deadline: "2026-12-10", state: PortalPeriodState.UPCOMING });
    const fetch = await open(MANAGE, { [PERIODS]: [ok([november, october]), { status: 201, body: { data: added } }] });

    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.ADD_PERIOD }));
    expect(within(dialog()).getByRole("button", { name: FamilyPortalText.SAVE })).toBeDisabled();
    await type(FamilyPortalText.NAME_LABEL, "Reports for December");
    await type(FamilyPortalText.OPENS_LABEL, "2026-12-14");
    await type(FamilyPortalText.CLOSES_LABEL, "2026-12-18");
    await type(FamilyPortalText.DUE_LABEL, "2026-12-10");
    await userEvent.click(within(dialog()).getByRole("button", { name: FamilyPortalText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(bodyOf(calls(fetch, "POST")[0]!)).toEqual({ name: "Reports for December", opens_on: "2026-12-14", closes_on: "2026-12-18", fill_deadline: "2026-12-10", covers_from: null, covers_to: null });
    expect(await screen.findByText("Reports for December")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says what is wrong once a field was touched, before Save", async () => {
    await open();
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.ADD_PERIOD }));

    await type(FamilyPortalText.NAME_LABEL, "Reports");
    await type(FamilyPortalText.OPENS_LABEL, "2026-12-14");
    await type(FamilyPortalText.CLOSES_LABEL, "2026-12-10");
    await type(FamilyPortalText.DUE_LABEL, "2026-12-14");

    expect(within(dialog()).getByText(FamilyPortalText.DATE_ORDER)).toBeInTheDocument();
    expect(within(dialog()).getByText(FamilyPortalText.DUE_ORDER)).toBeInTheDocument();
    expect(within(dialog()).getByRole("button", { name: FamilyPortalText.SAVE })).toBeDisabled();
  });

  it("refuses a period that shares a day with another before it is sent", async () => {
    const fetch = await open();
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.ADD_PERIOD }));

    await type(FamilyPortalText.NAME_LABEL, "Clash");
    await type(FamilyPortalText.OPENS_LABEL, "2026-11-28");
    await type(FamilyPortalText.CLOSES_LABEL, "2026-12-02");
    await type(FamilyPortalText.DUE_LABEL, "2026-11-25");

    expect(within(dialog()).getByText(FamilyPortalText.OVERLAP)).toBeInTheDocument();
    expect(calls(fetch, "POST")).toHaveLength(0);
  });

  it("shows what the server refused and keeps the dialog", async () => {
    await open(MANAGE, { [PERIODS]: [ok([november, october]), { status: 409, body: { errors: "Another period already shares a day with this one" } }] });
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.ADD_PERIOD }));
    await type(FamilyPortalText.NAME_LABEL, "Reports");
    await type(FamilyPortalText.OPENS_LABEL, "2026-12-14");
    await type(FamilyPortalText.CLOSES_LABEL, "2026-12-18");
    await type(FamilyPortalText.DUE_LABEL, "2026-12-10");

    await userEvent.click(within(dialog()).getByRole("button", { name: FamilyPortalText.SAVE }));

    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Another period already shares a day with this one");
  });

  it("opens a period to change it, with Save off until it differs", async () => {
    const fetch = await open(MANAGE, { [guardianPortalPeriodPath(PERIOD_ID)]: [ok({ ...october, closes_on: "2026-10-31" })] });
    await userEvent.click(screen.getByRole("button", { name: `${FamilyPortalText.ROW_ACTIONS}: Reports for October` }));
    await userEvent.click(screen.getByRole("menuitem", { name: FamilyPortalText.EDIT }));

    expect(within(dialog()).getByLabelText(FamilyPortalText.NAME_LABEL)).toHaveValue("Reports for October");
    expect(within(dialog()).getByRole("button", { name: FamilyPortalText.SAVE })).toBeDisabled();
    await type(FamilyPortalText.CLOSES_LABEL, "2026-10-31");
    await userEvent.click(within(dialog()).getByRole("button", { name: FamilyPortalText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(bodyOf(calls(fetch, "PUT")[0]!).closes_on).toBe("2026-10-31");
  });

  it("deletes a period after asking", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = await open(MANAGE, { [guardianPortalPeriodPath(PERIOD_ID)]: [ok({ id: PERIOD_ID })] });
    const remove = async () => {
      await userEvent.click(screen.getByRole("button", { name: `${FamilyPortalText.ROW_ACTIONS}: Reports for October` }));
      await userEvent.click(screen.getByRole("menuitem", { name: FamilyPortalText.DELETE }));
    };

    await remove();
    expect(calls(fetch, "DELETE")).toHaveLength(0);
    await remove();

    await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
    expect(ask).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(screen.queryByText("Reports for October")).toBeNull());
  });

  it("says there is no period yet, and offers the first", async () => {
    await open(MANAGE, { [PERIODS]: [ok([])] });

    expect(screen.getByText(FamilyPortalText.EMPTY_TITLE)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: FamilyPortalText.ADD_PERIOD }));
    expect(screen.getByRole("dialog", { name: FamilyPortalText.ADD_TITLE })).toBeInTheDocument();
  });

  it("shows someone who may only look the settings and the periods, with nothing to press", async () => {
    await open(READ);

    expect(screen.getByRole("switch", { name: FamilyPortalText.PORTAL_LABEL })).toBeDisabled();
    expect(screen.getByRole("button", { name: new RegExp(`^${FamilyPortalText.SESSION_LABEL}`) })).toBeDisabled();
    expect(screen.queryByRole("button", { name: FamilyPortalText.ADD_PERIOD })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: FamilyPortalText.COLUMN_ACTIONS })).toBeNull();
    expect(screen.getByText("Reports for October")).toBeInTheDocument();
  });

  it("is closed to someone with no right to see it, and asks the server for nothing", async () => {
    session.user = validMe({ permissions: [Permission.USE] });
    const fetch = mockApi({});
    render(FamilyPortalPage);

    expect(await screen.findByText(ClassText.FORBIDDEN_TITLE)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("offers to try again after a failure", async () => {
    const fetch = mockApi({ [PORTAL]: [{ status: 500, body: { errors: "x" } }, ok(portalFixture())], [PERIODS]: [ok([october]), ok([october])] });
    session.user = validMe({ permissions: MANAGE });
    render(FamilyPortalPage);

    await userEvent.click(await screen.findByRole("button", { name: /try again/i }));

    await vi.waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(2));
    expect(await screen.findByRole("heading", { name: FamilyPortalText.PERIODS_HEADING })).toBeInTheDocument();
  });
});
