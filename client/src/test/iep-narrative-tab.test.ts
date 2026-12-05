import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportPeriodsPath, iepReportQueuePath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

const pageState = vi.hoisted(() => ({ params: {}, url: new URL("http://x.test/iep/narrative") }));
const nav = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: pageState }));
vi.mock("$app/navigation", () => nav);
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: NarrativeTab } = await import("../routes/(app)/iep/(overview)/narrative/+page.svelte");

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const empty = () => mockApi({ [iepReportPeriodsPath("WEEKLY")]: [ok({ items: [] })], [iepReportQueuePath({ queue: "AWAITING", page: "1", size: "10" })]: [ok({ items: [reportItem()], paging: { page: 1, size: 10, total: 1, total_pages: 1 } })] });

describe("the Narrative tab of the IEP page", () => {
  afterEach(() => {
    cleanup();
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("offers a reviewer the narratives by period and the ones that wait for them, and the writer Narrative Texts", async () => {
    empty();
    as([Permission.IEP_READ, Permission.IEP_MANAGE, Permission.IEP_WRITE]);
    render(NarrativeTab);

    expect(await screen.findByRole("radio", { name: "Awaiting My Review" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "By Period" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Narrative Texts" })).toBeInTheDocument();
  });

  it("asks the address for the awaiting list and shows the queue of reports of the reviewer", async () => {
    pageState.url = new URL("http://x.test/iep/narrative?view=awaiting");
    empty();
    as([Permission.IEP_READ, Permission.IEP_APPROVE]);
    render(NarrativeTab);

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(document.getElementById("iep-narrative-view-awaiting")).toBeChecked();
    pageState.url = new URL("http://x.test/iep/narrative");
  });

  it("shows someone who only writes no choice between views", async () => {
    empty();
    as([Permission.IEP_READ, Permission.IEP_WRITE]);
    render(NarrativeTab);

    expect(await screen.findByText("No reports yet.")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Awaiting My Review" })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Monthly" }));
    expect(nav.goto).toHaveBeenCalledWith("/iep/narrative?kind=MONTHLY", { replaceState: true });
  });
});
