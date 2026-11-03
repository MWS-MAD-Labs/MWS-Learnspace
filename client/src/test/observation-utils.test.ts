import { describe, expect, it } from "vitest";
import { InstrumentText, ObservationText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { FedcRating, ObservationStatus } from "#lib/constants/observation.ts";
import {
  answeredCount,
  assignProblem,
  emptyAssignForm,
  instrumentCell,
  instrumentErrors,
  isComplete,
  isOpen,
  observationCell,
  parseInstrumentBody,
  questionCount,
  ratingsOf,
  sortInstruments,
  toAnswers,
  toDefinitionBody,
} from "#lib/utils/observation.ts";
import { assignmentItem, definitionItem, fedcBody, fedcResult } from "./observation-fixtures.ts";

const TODAY = "2026-11-03";

describe("observation cells", () => {
  it("shows one value per cell, with a dash for a missing NIS", () => {
    const item = assignmentItem();
    expect(["nis", "instrument", "teacher", "due"].map((key) => observationCell(item, key))).toEqual(["2400001", "FEDC Sample v1", "Rina Teacher", "2026-11-20"]);
    expect(observationCell(assignmentItem({ student: { ...item.student, nis: null } }), "nis")).toBe("-");
  });

  it("knows which statuses are still open", () => {
    expect(Object.values(ObservationStatus).filter(isOpen)).toEqual([ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS]);
  });
});

describe("instrument cells", () => {
  it("counts the questions of all milestones", () => {
    expect(questionCount(fedcBody())).toBe(3);
    expect(instrumentCell(definitionItem(), "questions")).toBe("3");
  });

  it("says published or draft, and lists the newest version of a key first", () => {
    expect(instrumentCell(definitionItem(), "status")).toBe(InstrumentText.PUBLISHED);
    expect(instrumentCell(definitionItem({ published: false }), "status")).toBe(InstrumentText.DRAFT);
    const versions = sortInstruments([definitionItem({ id: "a", version: 1 }), definitionItem({ id: "b", version: 2 }), definitionItem({ id: "c", key: "aaa", version: 1 })]);
    expect(versions.map((item) => `${item.key}:${item.version}`)).toEqual(["aaa:1", "fedc-sample:2", "fedc-sample:1"]);
  });
});

describe("assignProblem", () => {
  const full = { ...emptyAssignForm(), studentId: "s", teacherId: "t", instrumentId: "i", due: TODAY };

  it("asks for every field, then refuses a due date in the past", () => {
    expect(assignProblem(emptyAssignForm(), TODAY)).toBe(ObservationText.PICK_ALL);
    expect(assignProblem({ ...full, teacherId: "" }, TODAY)).toBe(ObservationText.PICK_ALL);
    expect(assignProblem({ ...full, due: "2026-11-02" }, TODAY)).toBe(ObservationText.PAST_DUE);
    expect(assignProblem(full, TODAY)).toBeUndefined();
  });
});

describe("parseInstrumentBody", () => {
  it("reads valid questions", () => {
    expect(parseInstrumentBody(JSON.stringify(fedcBody()))).toEqual({ body: fedcBody() });
  });

  it("says when the text is not JSON, is too long, or has the wrong shape", () => {
    expect(parseInstrumentBody("{nope")).toEqual({ error: InstrumentText.BODY_INVALID });
    expect(parseInstrumentBody(" ".repeat(LIMITS.OBSERVATION_JSON_MAX + 1))).toEqual({ error: InstrumentText.BODY_TOO_LONG });
    expect("error" in parseInstrumentBody(JSON.stringify({ milestones: [] }))).toBe(true);
    expect("error" in parseInstrumentBody(JSON.stringify({ ...fedcBody(), scores: 1 }))).toBe(true);
  });

  it("refuses repeated milestone and item ids", () => {
    const milestone = fedcBody().milestones[0]!;
    expect(parseInstrumentBody(JSON.stringify({ milestones: [milestone, milestone] }))).toEqual({ error: "Milestone id 1 is used twice" });
    const twice = { milestones: [{ ...milestone, items: [milestone.items[0], milestone.items[0]] }] };
    expect(parseInstrumentBody(JSON.stringify(twice))).toEqual({ error: "Item id a is used twice" });
  });

  it("refuses items beyond their limits", () => {
    const long = { milestones: [{ id: 1, title: "M", items: [{ id: "a", number: "1", text: "x".repeat(LIMITS.OBSERVATION_ITEM_TEXT_MAX + 1) }] }] };
    expect("error" in parseInstrumentBody(JSON.stringify(long))).toBe(true);
  });
});

describe("instrument form", () => {
  const body = JSON.stringify(fedcBody());

  it("needs a key, a title and valid questions", () => {
    expect(instrumentErrors({ key: "", title: "", body: "" })).toEqual({ key: InstrumentText.KEY_REQUIRED, title: InstrumentText.TITLE_REQUIRED, body: InstrumentText.BODY_INVALID });
    expect(instrumentErrors({ key: "k", title: "t", body })).toEqual({});
    expect(instrumentErrors({ key: "k".repeat(LIMITS.OBSERVATION_KEY_MAX + 1), title: "t", body }).key).toBe(InstrumentText.KEY_REQUIRED);
  });

  it("builds the request with trimmed text, or nothing when the questions are wrong", () => {
    expect(toDefinitionBody({ key: " k ", title: " T ", body }, "FEDC" as never)).toMatchObject({ key: "k", title: "T", type: "FEDC" });
    expect(toDefinitionBody({ key: "k", title: "T", body: "{" }, "FEDC" as never)).toBeNull();
  });
});

describe("answers", () => {
  const body = fedcBody();

  it("reads ratings from a result and drops empty picks when sending", () => {
    const ratings = ratingsOf(fedcResult());
    expect(ratings).toEqual({ a: FedcRating.ALWAYS });
    expect(ratingsOf(null)).toEqual({});
    expect(toAnswers({ a: FedcRating.NEVER, b: undefined })).toEqual([{ item_id: "a", rating: FedcRating.NEVER }]);
  });

  it("counts answered questions and knows when all are answered", () => {
    expect(answeredCount({ a: FedcRating.ALWAYS, b: undefined })).toBe(1);
    expect(isComplete(body, { a: FedcRating.ALWAYS, b: FedcRating.NEVER })).toBe(false);
    expect(isComplete(body, { a: FedcRating.ALWAYS, b: FedcRating.NEVER, c: FedcRating.SOMETIMES })).toBe(true);
  });
});
