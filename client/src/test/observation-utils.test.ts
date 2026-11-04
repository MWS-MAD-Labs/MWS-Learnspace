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
  type InstrumentForm,
  toFedcBody,
  newQuestion,
  newMilestone,
  moved,
  hasInstrumentErrors,
  fromDefinition,
  emptyInstrumentForm,
  isComplete,
  isOpen,
  observationCell,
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

describe("instrument form", () => {
  const form = () => fromDefinition(definitionItem({ published: false }), "edit");
  const filled = (overrides: Partial<InstrumentForm> = {}): InstrumentForm => ({ ...form(), key: "k", title: "T", editing: null, keyLocked: false, ...overrides });

  it("starts with one milestone holding one empty question, and asks for everything", () => {
    const errors = instrumentErrors(emptyInstrumentForm());

    expect(errors.key).toBe(InstrumentText.KEY_REQUIRED);
    expect(errors.title).toBe(InstrumentText.TITLE_REQUIRED);
    expect(Object.values(errors.milestones)).toEqual([InstrumentText.MILESTONE_REQUIRED]);
    expect(Object.values(errors.questions)).toEqual([InstrumentText.QUESTION_REQUIRED]);
    expect(hasInstrumentErrors(errors)).toBe(true);
  });

  it("accepts a complete form and says nothing", () => {
    expect(hasInstrumentErrors(instrumentErrors(filled()))).toBe(false);
  });

  it("refuses text beyond the limits, and nothing left in a milestone", () => {
    const base = filled();
    const long = { ...base, key: "k".repeat(LIMITS.OBSERVATION_KEY_MAX + 1) };
    const noQuestions = { ...base, milestones: [{ ...base.milestones[0]!, questions: [] }] };
    const noMilestones = { ...base, milestones: [] };

    expect(instrumentErrors(long).key).toBe(InstrumentText.KEY_REQUIRED);
    expect(instrumentErrors(noQuestions).milestones[base.milestones[0]!.uid]).toBe(InstrumentText.NO_QUESTIONS);
    expect(instrumentErrors(noMilestones).structure).toBe(InstrumentText.NO_MILESTONES);
  });

  it("refuses more milestones and questions than the server takes", () => {
    const base = filled();
    const question = base.milestones[0]!.questions[0]!;
    const manyQuestions = { ...base, milestones: [{ ...base.milestones[0]!, questions: Array.from({ length: LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX + 1 }, (_, i) => ({ ...question, uid: `x${i}` })) }] };
    const manyMilestones = { ...base, milestones: Array.from({ length: LIMITS.OBSERVATION_MILESTONES_MAX + 1 }, (_, i) => ({ ...base.milestones[0]!, uid: `m${i}` })) };

    expect(instrumentErrors(manyQuestions).milestones[base.milestones[0]!.uid]).toBe(InstrumentText.TOO_MANY_QUESTIONS);
    expect(instrumentErrors(manyMilestones).structure).toBe(InstrumentText.TOO_MANY_MILESTONES);
  });

  it("gives a new question and milestone the next free id, and never reuses an id", () => {
    const milestones = form().milestones;

    expect(newMilestone(milestones).id).toBe(3);
    expect(newQuestion(milestones).id).toBe("q1");
    const withQ1 = [{ ...milestones[0]!, questions: [...milestones[0]!.questions, newQuestion(milestones)] }];
    expect(newQuestion(withQ1).id).toBe("q2");
  });

  it("turns a form into the request body with trimmed text, numbers by position, and ids that stay", () => {
    const edited = filled({ key: " k ", title: " T " });
    const body = toDefinitionBody(edited, "FEDC" as never)!;

    expect(body).toMatchObject({ key: "k", title: "T", type: "FEDC" });
    expect(body.body).toEqual(fedcBody());
  });

  it("keeps ids when a question moves, and renumbers by position", () => {
    const base = filled();
    const swapped = { ...base, milestones: [{ ...base.milestones[0]!, questions: moved(base.milestones[0]!.questions, 0, 1) }, base.milestones[1]!] };

    const items = toFedcBody(swapped)!.milestones[0]!.items;

    expect(items.map((item) => [item.id, item.number])).toEqual([["b", "1.1"], ["a", "1.2"]]);
  });

  it("builds nothing when the form is not complete", () => {
    expect(toDefinitionBody(emptyInstrumentForm(), "FEDC" as never)).toBeNull();
  });

  it("makes the form of an existing instrument: edit keeps the draft, new version leaves it and locks the key", () => {
    const draftItem = definitionItem({ published: false });

    expect(fromDefinition(draftItem, "edit")).toMatchObject({ key: "fedc-sample", editing: draftItem.id, keyLocked: true });
    expect(fromDefinition(draftItem, "version")).toMatchObject({ editing: null, keyLocked: true });
    expect(toFedcBody(fromDefinition(draftItem, "version"))).toEqual(fedcBody());
  });

  it("moves an item one place and stays put at the ends", () => {
    expect(moved(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"]);
    expect(moved(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"]);
    expect(moved(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"]);
    expect(moved(["a"], 5, 1)).toEqual(["a"]);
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
