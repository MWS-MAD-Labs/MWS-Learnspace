import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IepReportTypeLabel } from "#lib/constants/copy.ts";
import { mockApi } from "./academic-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {}, url: new URL("http://app.test/iep/reports") } }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: ReportsPage } = await import("../routes/(app)/iep/(overview)/reports/+page.svelte");

const open = (path: string) => {
  pageState.url = new URL(`http://app.test${path}`);
  mockApi({});
  render(ReportsPage);
};

afterEach(() => {
  cleanup();
  goto.mockClear();
  vi.unstubAllGlobals();
});

describe("the Reports tab of the IEP", () => {
  it("offers the four kinds of report and opens on the one of the address", () => {
    open("/iep/reports?kind=SEMESTER");
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(screen.getByRole("radio", { name: IepReportTypeLabel.SEMESTER })).toBeChecked();
  });

  it("opens on Weekly without a kind, and puts the kind picked in the address", async () => {
    open("/iep/reports");
    expect(screen.getByRole("radio", { name: IepReportTypeLabel.WEEKLY })).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: IepReportTypeLabel.MONTHLY }));
    expect(goto).toHaveBeenCalledWith("/iep/reports?kind=MONTHLY", { replaceState: true });
  });
});
