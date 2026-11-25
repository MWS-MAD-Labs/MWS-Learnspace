import { describe, expect, it } from "vitest";
import { IepEvidenceVersionAction } from "#lib/constants/iep.ts";
import { versionNames } from "#lib/utils/iep-evidence-versions.ts";

const v = (version_number: number, action: IepEvidenceVersionAction) => ({ version_number, action });
const { SAVED, SUBMITTED, RESTORED } = IepEvidenceVersionAction;

describe("the names of the versions of a week", () => {
  it("starts at V0.1, makes each save a small step, and a submit the next big one", () => {
    const names = versionNames([v(1, SAVED), v(2, SAVED), v(3, SAVED), v(4, SUBMITTED), v(5, SAVED), v(6, SUBMITTED)]);
    expect([...names.values()]).toEqual(["V0.1", "V0.2", "V0.3", "V1.0", "V1.1", "V2.0"]);
  });

  it("counts a version written again as a small step", () => {
    const names = versionNames([v(1, SAVED), v(2, SAVED), v(3, RESTORED)]);
    expect(names.get(3)).toBe("V0.3");
  });

  it("gives the same names however the list is ordered", () => {
    const newestFirst = versionNames([v(3, SUBMITTED), v(2, SAVED), v(1, SAVED)]);
    expect([newestFirst.get(1), newestFirst.get(2), newestFirst.get(3)]).toEqual(["V0.1", "V0.2", "V1.0"]);
  });

  it("names a week submitted at once V1.0, and a week with no version nothing", () => {
    expect(versionNames([v(1, SUBMITTED)]).get(1)).toBe("V1.0");
    expect(versionNames([]).size).toBe(0);
  });
});
