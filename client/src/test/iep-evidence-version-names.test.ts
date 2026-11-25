import { describe, expect, it } from "vitest";
import { IepEvidenceVersionAction } from "#lib/constants/iep.ts";
import { versionNames } from "#lib/utils/iep-evidence-versions.ts";

const v = (version_number: number, action: IepEvidenceVersionAction) => ({ version_number, action });

describe("the names of the versions of a week", () => {
  it("starts at V1, makes each save a small step, and a submit a big one", () => {
    const names = versionNames([v(1, IepEvidenceVersionAction.SAVED), v(2, IepEvidenceVersionAction.SAVED), v(3, IepEvidenceVersionAction.SAVED), v(4, IepEvidenceVersionAction.SUBMITTED), v(5, IepEvidenceVersionAction.SAVED), v(6, IepEvidenceVersionAction.SUBMITTED)]);
    expect([...names.values()]).toEqual(["V1", "V1.1", "V1.2", "V2", "V2.1", "V3"]);
  });

  it("counts a version written again as a small step", () => {
    const names = versionNames([v(1, IepEvidenceVersionAction.SAVED), v(2, IepEvidenceVersionAction.SAVED), v(3, IepEvidenceVersionAction.RESTORED)]);
    expect(names.get(3)).toBe("V1.2");
  });

  it("gives the same names however the list is ordered", () => {
    const newestFirst = versionNames([v(3, IepEvidenceVersionAction.SUBMITTED), v(2, IepEvidenceVersionAction.SAVED), v(1, IepEvidenceVersionAction.SAVED)]);
    expect([newestFirst.get(1), newestFirst.get(2), newestFirst.get(3)]).toEqual(["V1", "V1.1", "V2"]);
  });

  it("names a week with one version V1, and a week with none nothing", () => {
    expect(versionNames([v(1, IepEvidenceVersionAction.SUBMITTED)]).get(1)).toBe("V1");
    expect(versionNames([]).size).toBe(0);
  });
});
