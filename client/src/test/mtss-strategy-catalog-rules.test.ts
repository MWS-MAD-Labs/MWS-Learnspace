import { describe, expect, it } from "vitest";
import { MtssTier } from "#lib/constants/mtss.ts";
import { emptyStrategyForm, minutesOf, strategyBody, strategyChanged, strategyFormErrors, strategyFormFrom, type StrategyForm } from "#lib/utils/mtss-strategy-catalog.ts";
import { catalogStrategy } from "./intervention-fixtures.ts";

const whole = (over: Partial<StrategyForm> = {}): StrategyForm => ({ ...emptyStrategyForm(), name: "Echo Reading", overview: "Repeat after the teacher.", how_it_works: "The teacher reads, the student repeats.", tiers: [MtssTier.TIER_2], focus_area_ids: ["a1"], ...over });
const keys = (form: StrategyForm) => Object.keys(strategyFormErrors(form)).sort();

describe("what is wrong with a strategy", () => {
  it("is a name, an overview, how it works, a tier and a focus area when the form is empty, and nothing for a whole one", () => {
    expect(keys(emptyStrategyForm())).toEqual(["focus_areas", "how_it_works", "name", "overview", "tiers"]);
    expect(keys(whole())).toEqual([]);
  });

  it("keeps the name from being blank or too long, and the focus areas from being none or too many", () => {
    expect(keys(whole({ name: "  " }))).toEqual(["name"]);
    expect(keys(whole({ name: "x".repeat(101) }))).toEqual(["name"]);
    expect(keys(whole({ focus_area_ids: Array.from({ length: 10 }, (_, i) => `a${i}`) }))).toEqual([]);
    expect(keys(whole({ focus_area_ids: Array.from({ length: 11 }, (_, i) => `a${i}`) }))).toEqual(["focus_areas"]);
  });

  it("takes minutes that are whole and from 5 to 240, or none", () => {
    for (const ok of ["", "5", "240", " 15 "]) expect(keys(whole({ duration: ok }))).toEqual([]);
    for (const bad of ["4", "241", "1.5", "abc", "-5", "1000"]) expect(keys(whole({ duration: bad }))).toEqual(["duration"]);
    expect([minutesOf(""), minutesOf("15"), minutesOf("4"), minutesOf("x")]).toEqual([null, 15, undefined, undefined]);
  });

  it("takes up to eight tags and none twice, whatever the letters, and ignores an empty row", () => {
    expect(keys(whole({ tags: ["reading", "", "group"] }))).toEqual([]);
    expect(keys(whole({ tags: ["reading", " Reading "] }))).toEqual(["tags"]);
    expect(keys(whole({ tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }))).toEqual(["tags"]);
  });
});

describe("the request of a strategy", () => {
  it("sends trimmed text, the lists without empty rows, lower case tags and the minutes as a number", () => {
    expect(strategyBody(whole({ name: " Echo ", best_for: ["  Slow readers ", ""], steps: ["", ""], tags: ["Reading", "  "], duration: "20", group_friendly: true }))).toEqual({
      name: "Echo",
      overview: "Repeat after the teacher.",
      how_it_works: "The teacher reads, the student repeats.",
      tiers: ["TIER_2"],
      focus_area_ids: ["a1"],
      best_for: ["Slow readers"],
      steps: [],
      materials: [],
      duration_minutes: 20,
      group_friendly: true,
      tags: ["reading"],
    });
  });

  it("sends no minutes when none were written, and nothing when they do not fit", () => {
    expect(strategyBody(whole())!.duration_minutes).toBeNull();
    expect(strategyBody(whole({ duration: "1" }))).toBeNull();
  });
});

describe("whether a strategy changed", () => {
  it("opens as it is, with a row to write in for each empty list, and counts only a real difference", () => {
    const now = catalogStrategy();
    const form = strategyFormFrom(now);

    expect(form.materials).toEqual([""]);
    expect(form.duration).toBe("15");
    expect(strategyChanged(form, now)).toBe(false);
    expect(strategyChanged({ ...form, name: " Read Aloud " }, now)).toBe(false);
    expect(strategyChanged({ ...form, tiers: [MtssTier.TIER_2, MtssTier.TIER_1] }, now)).toBe(false);
    expect(strategyChanged({ ...form, tags: ["Reading"] }, now)).toBe(false);
    expect(strategyChanged({ ...form, overview: "Another" }, now)).toBe(true);
    expect(strategyChanged({ ...form, steps: ["Read it in turns", "Choose a short text"] }, now)).toBe(true);
    expect(strategyChanged({ ...form, materials: ["A book"] }, now)).toBe(true);
    expect(strategyChanged({ ...form, group_friendly: false }, now)).toBe(true);
    expect(strategyChanged({ ...form, duration: "" }, now)).toBe(true);
    expect(strategyChanged({ ...form, focus_area_ids: ["a2"] }, now)).toBe(true);
  });
});
