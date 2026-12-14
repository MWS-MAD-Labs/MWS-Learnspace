import { describe, expect, it } from "vitest";

// A side card next to a main card is as tall as it and scrolls inside, never longer: the rule lives in the `side-fits-main` mixins.
const sources = import.meta.glob("/src/**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const SIDE_PANELS = [
  "/src/lib/components/class-narrative/NarrativeReviewPanel.svelte",
  "/src/routes/(app)/classes/reports/[id]/+page.svelte",
  "/src/lib/components/ui/SplitPane.svelte",
  "/src/lib/components/iep/IepReportGuardianView.svelte",
];

describe("a side panel beside a main card", () => {
  it("fits the height of the main card and scrolls inside", () => {
    const wrong = SIDE_PANELS.filter((path) => {
      const style = sources[path]?.split("<style")[1] ?? "";
      return !/@include side-fits-main/.test(style);
    });
    expect(wrong).toEqual([]);
  });
});
