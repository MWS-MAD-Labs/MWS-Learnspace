import { describe, expect, it } from "bun:test";
import { progressOf, seesAll, seesSummary, visibleSections, type NarrativeViewer } from "../service/class-narrative-visibility";

const sections = [{ subject_id: "math" }, { subject_id: "art" }, { subject_id: "pbl" }];
const writers = new Map([["math", ["p-math"]], ["art", ["p-art", "p-home"]], ["pbl", []]]);
const viewer = (over: Partial<NarrativeViewer> = {}): NarrativeViewer => ({ personId: "p-math", reviewer: false, manages: false, readsAll: false, homeroom: false, ...over });

describe("who sees which part of a narrative", () => {
  it("shows a writer only the subjects they write, and no summary", () => {
    expect(visibleSections(sections, writers, viewer()).map((row) => row.subject_id)).toEqual(["math"]);
    expect(seesSummary(viewer())).toBe(false);
    expect(seesAll(viewer())).toBe(false);
  });

  it("shows the homeroom teacher the summary and the subjects they write", () => {
    const home = viewer({ personId: "p-home", homeroom: true });
    expect(visibleSections(sections, writers, home).map((row) => row.subject_id)).toEqual(["art"]);
    expect(seesSummary(home)).toBe(true);
    expect(seesAll(home)).toBe(false);
  });

  it("shows reviewers, managers and those who read every class everything", () => {
    for (const over of [{ reviewer: true }, { manages: true }, { readsAll: true }]) {
      const all = viewer({ personId: "p-other", ...over });
      expect(visibleSections(sections, writers, all)).toHaveLength(3);
      expect(seesSummary(all)).toBe(true);
    }
  });

  it("shows nothing to someone who writes nothing and reviews nothing", () => {
    expect(visibleSections(sections, writers, viewer({ personId: "p-none" }))).toEqual([]);
  });

  it("counts the progress over every part that has a writer", () => {
    expect(progressOf([{ has_writer: true, done: true }, { has_writer: true, done: false }, { has_writer: false, done: false }], { has_writer: true, done: false })).toEqual({ done: 1, total: 3 });
    expect(progressOf([], null)).toEqual({ done: 0, total: 0 });
  });
});
