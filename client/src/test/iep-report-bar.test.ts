import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { IepDesignState } = await import("#lib/stores/iep-design.svelte.ts");

const action = (key: string) => ({ key, label: "Send to Coordinator", primary: true, disabled: false, loading: false, run: () => undefined });

describe("what the pages put at the right of the row of tabs", () => {
  const student = () => {
    const state = new IepDesignState("", () => "");
    state.barHosted = true;
    return state;
  };

  it("keeps the buttons of each page, in the order they came, and takes them out when the page lets them go", () => {
    const state = student();

    state.claimActions("a", [action("one")]);
    state.claimActions("b", [action("two")]);
    state.claimActions("a", [action("three")]);

    expect(state.barActions.flatMap((entry) => entry.items.map((item) => item.key))).toEqual(["two", "three"]);
    expect(state.holdsActions("a")).toBe(true);
    state.releaseActions("a");
    expect(state.holdsActions("a")).toBe(false);
    expect(state.barActions.map((entry) => entry.owner)).toEqual(["b"]);
  });

  it("is held by no page when the layout does not show it, so each page draws its own button", () => {
    const state = new IepDesignState("", () => "");

    state.claimActions("a", [action("one")]);

    expect(state.holdsActions("a")).toBe(false);
  });
});
