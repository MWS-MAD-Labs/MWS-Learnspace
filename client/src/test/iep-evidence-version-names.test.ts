import { describe, expect, it } from "vitest";
import { versionNames } from "#lib/utils/iep-evidence-versions.ts";

const v = (version_number: number, action: "SAVED" | "SUBMITTED" | "RESTORED") => ({ version_number, action });

describe("the names of the versions of a week", () => {
  it("starts at V1, makes each save a small step, and a submit a big one", () => {
    const names = versionNames([v(1, "SAVED"), v(2, "SAVED"), v(3, "SAVED"), v(4, "SUBMITTED"), v(5, "SAVED"), v(6, "SUBMITTED")]);
    expect([...names.values()]).toEqual(["V1", "V1.1", "V1.2", "V2", "V2.1", "V3"]);
  });

  it("counts a version written again as a small step", () => {
    const names = versionNames([v(1, "SAVED"), v(2, "SAVED"), v(3, "RESTORED")]);
    expect(names.get(3)).toBe("V1.2");
  });

  it("gives the same names however the list is ordered", () => {
    const newestFirst = versionNames([v(3, "SUBMITTED"), v(2, "SAVED"), v(1, "SAVED")]);
    expect([newestFirst.get(1), newestFirst.get(2), newestFirst.get(3)]).toEqual(["V1", "V1.1", "V2"]);
  });

  it("names a week with one version V1, and a week with none nothing", () => {
    expect(versionNames([v(1, "SUBMITTED")]).get(1)).toBe("V1");
    expect(versionNames([]).size).toBe(0);
  });
});
