import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";

const steps = [
  { key: "a", what: "Approved", who: "Koordinator SE", when: "3 Dec 2026, 10:51" },
  { key: "b", what: "Sent to Editor", who: "Wali Kelas", when: "3 Dec 2026, 10:50", comment: "Please check" },
];

describe("the review trail", () => {
  it("reads each step as a date with what was done, by whom, and the reason when there is one", () => {
    render(ReviewTrail, { steps, empty: "Nothing yet" });
    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByText("Wali Kelas")).toBeInTheDocument();
    expect(screen.getByText("Please check")).toBeInTheDocument();
    expect(screen.getByText("3 Dec 2026, 10:51").tagName).toBe("DT");
  });

  it("says so when there is no step", () => {
    render(ReviewTrail, { steps: [], empty: "Nothing yet" });
    expect(screen.getByText("Nothing yet")).toBeInTheDocument();
  });
});
