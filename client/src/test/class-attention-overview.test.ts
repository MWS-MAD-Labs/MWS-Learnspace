import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classAttentionPath } from "#lib/constants/api.ts";
import { readMonth } from "#lib/utils/class-report.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";

const pageState = vi.hoisted(() => ({ params: { id: "7c1e0000-0000-4000-8000-000000000001" } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Card } = await import("#lib/components/classes/ClassAttentionOverview.svelte");

const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the students who need attention in the Overview of a class", () => {
  it("lists each student with the reasons, and a name leads to the report, the attendance or the interventions by the first reason", async () => {
    mockApi({
      [classAttentionPath(CLASS_ID)]: [
        ok({
          students: [
            { id: ANA, full_name: "Ana Lestari", reasons: [{ kind: "LOW_LEVEL", count: 2, detail: "English, Science" }, { kind: "ABSENCE", count: 4, detail: "4" }] },
            { id: BUDI, full_name: "Budi Santoso", reasons: [{ kind: "MTSS", count: 1, detail: "1" }] },
          ],
        }),
      ],
    });
    render(Card);

    const ana = (await screen.findByRole("link", { name: "Ana Lestari" })).closest("li")!;
    expect(screen.getByRole("link", { name: "Ana Lestari" })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${readMonth(null)}`);
    expect(within(ana).getByText("Low Level")).toBeInTheDocument();
    expect(within(ana).getByText("English, Science")).toBeInTheDocument();
    expect(within(ana).getByText("Unexcused Absences")).toBeInTheDocument();
    expect(within(ana).getByText("4")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Budi Santoso" })).toHaveAttribute("href", `/classes/${CLASS_ID}/interventions`);
  });

  it("says so when no student needs attention", async () => {
    mockApi({ [classAttentionPath(CLASS_ID)]: [ok({ students: [] })] });
    render(Card);

    expect(await screen.findByText("No student needs attention now.")).toBeInTheDocument();
  });
});
