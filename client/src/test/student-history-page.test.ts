import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { studentFedcHistoryPath } from "#lib/constants/api.ts";
import { ButtonLabel, ObservationText, StudentHistoryText } from "#lib/constants/copy.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { ASSIGNMENT_ID, OTHER_ASSIGNMENT_ID, STUDENT_ID, fedcResult, historyItem } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" } } }));

const { default: HistoryPage } = await import("../routes/(app)/observations/students/[id]/+page.svelte");

const PATH = studentFedcHistoryPath(STUDENT_ID);
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());

describe("/observations/students/[id]", () => {
  afterEach(() => {
    goto.mockClear();
    vi.unstubAllGlobals();
  });

  it("lists the completed observations as the server ordered them, one value per cell", async () => {
    mockApi({
      [PATH]: [
        ok([
          historyItem(),
          historyItem({ assignment_id: OTHER_ASSIGNMENT_ID, fedc: fedcResult({ observation_date: "2026-05-01", total_score: 2 }) }),
        ]),
      ],
    });
    render(HistoryPage);

    await screen.findByRole("table");
    expect(bodyRows().map((row) => cells(row).slice(0, 4))).toEqual([
      ["2026-11-03", "FEDC Sample v1", "Rina Teacher", "6/9"],
      ["2026-05-01", "FEDC Sample v1", "Rina Teacher", "2/9"],
    ]);
  });

  it("opens the observation from the row menu", async () => {
    mockApi({ [PATH]: [ok([historyItem()])] });
    render(HistoryPage);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `${ObservationText.ROW_ACTIONS}: FEDC Sample` }));
    await userEvent.click(screen.getByRole("menuitem", { name: StudentHistoryText.DETAILS }));

    expect(goto).toHaveBeenCalledWith(`/observations/${ASSIGNMENT_ID}`);
  });

  it("says so when the student has none", async () => {
    mockApi({ [PATH]: [ok([])] });
    render(HistoryPage);
    expect(await screen.findByText(StudentHistoryText.EMPTY)).toBeInTheDocument();
  });

  it("shows no access, and tries again after a failure", async () => {
    mockApi({ [PATH]: [{ status: 403, body: {} }] });
    const first = render(HistoryPage);
    expect(await screen.findByText(ObservationText.FORBIDDEN_TITLE)).toBeInTheDocument();
    first.unmount();

    mockApi({ [PATH]: [{ status: 500, body: {} }, ok([historyItem()])] });
    render(HistoryPage);
    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });
});
