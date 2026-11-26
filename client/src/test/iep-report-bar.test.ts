import { describe, expect, it, vi } from "vitest";
import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { IepDesignState } = await import("#lib/stores/iep-design.svelte.ts");

const bar = (owner: string) => ({ owner, state: {} as IepReportState });

describe("the place of the bar of the report in the row of tabs", () => {
  const student = () => {
    const state = new IepDesignState("", () => "");
    state.barHosted = true;
    return state;
  };

  it("is held by the first page that asks, refuses a second until it is let go, and lets the same page ask again", () => {
    const state = student();

    state.claimBar(bar("a"));
    state.claimBar(bar("b"));
    expect(state.holdsBar("a")).toBe(true);
    expect(state.holdsBar("b")).toBe(false);
    state.claimBar({ ...bar("a"), onrevise: () => undefined });
    expect(state.reportBar?.onrevise).toBeDefined();
    state.releaseBar("b");
    expect(state.holdsBar("a")).toBe(true);
    state.releaseBar("a");
    state.claimBar(bar("b"));
    expect(state.holdsBar("b")).toBe(true);
  });

  it("is held by no page when the layout does not show it, so each page draws its own", () => {
    const state = new IepDesignState("", () => "");

    state.claimBar(bar("a"));

    expect(state.holdsBar("a")).toBe(false);
  });

  it("keeps the commands of the IEP in the same way", () => {
    const state = student();
    const action = { key: "SUBMIT", label: "Send to Coordinator", primary: true, disabled: false, loading: false, run: () => undefined };

    state.claimActions("program", [action]);
    state.claimActions("other", []);

    expect(state.holdsActions("program")).toBe(true);
    expect(state.barActions?.items).toEqual([action]);
    state.releaseActions("program");
    expect(state.barActions).toBeNull();
  });
});
