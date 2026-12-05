import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IepRevisionText } from "#lib/constants/copy.ts";
import { IepReviewDecision, IepRevisionTarget } from "#lib/constants/iep.ts";
import { revisionFieldLabel } from "#lib/utils/iep-revision.ts";
import { reviewed } from "./iep-report-fixtures.ts";
import Trail from "#lib/components/iep/IepReportTrail.svelte";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const GOAL = "7b3f0000-0000-4000-8000-000000000001";
const ITEM = "a1a10000-0000-4000-8000-000000000001";
const item = (over: Record<string, unknown> = {}) => ({ id: ITEM, target: IepRevisionTarget.STRENGTHS, ref: null, comment: "Say more about the week", resolved: false, ...over });

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the points of a revision in the trail", () => {
  it("names each field, says what to put right, and whether it was fixed", () => {
    const review = { ...reviewed(IepReviewDecision.COORDINATOR_REVISION_REQUESTED), comment: "Look again", items: [item(), item({ id: "a1a10000-0000-4000-8000-000000000002", target: IepRevisionTarget.HOME_POINT, ref: "1", comment: "Too short", resolved: true })] };

    render(Trail, { reviews: [review] });

    const list = within(screen.getByRole("list", { name: IepRevisionText.CALLOUT }));
    expect(list.getAllByRole("listitem").map((row) => row.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Strengths Say more about the week Open", "Home-School Point 2 Too short Fixed"]);
    expect(revisionFieldLabel({ target: IepRevisionTarget.SCORE, ref: GOAL })).toBe("Score");
  });
});
