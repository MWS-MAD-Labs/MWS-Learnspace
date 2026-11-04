import { describe, expect, it, vi } from "vitest";
import { LIMITS } from "#lib/constants/limits.ts";
import { InstrumentsState } from "#lib/stores/instruments.svelte.ts";
import { definitionItem } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const opened = (mode: "new" | "edit" | "version" = "new") => {
  const state = new InstrumentsState();
  if (mode === "new") state.openNew();
  if (mode === "edit") state.openEdit(definitionItem({ published: false }));
  if (mode === "version") state.openNewVersion(definitionItem());
  return state;
};

describe("the instrument editor state", () => {
  it("never changes the key of an instrument that exists", () => {
    const state = opened("version");

    state.setKey("other");

    expect(state.form?.key).toBe("fedc-sample");
  });

  it("changes the key of a new one, cut to the limit", () => {
    const state = opened();

    state.setKey("k".repeat(LIMITS.OBSERVATION_KEY_MAX + 5));

    expect(state.form?.key).toHaveLength(LIMITS.OBSERVATION_KEY_MAX);
  });

  it("keeps one milestone and one question in each", () => {
    const state = opened("edit");
    const [first, second] = state.form!.milestones;

    state.removeMilestone(first!.uid);
    state.removeMilestone(second!.uid);
    expect(state.form!.milestones).toHaveLength(1);
    const only = state.form!.milestones[0]!;
    for (const question of [...only.questions]) state.removeQuestion(only.uid, question.uid);

    expect(state.form!.milestones[0]!.questions).toHaveLength(1);
  });

  it("stops adding at the limits", () => {
    const state = opened();
    const uid = state.form!.milestones[0]!.uid;

    for (let i = 0; i < LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX + 3; i += 1) state.addQuestion(uid);
    for (let i = 0; i < LIMITS.OBSERVATION_MILESTONES_MAX + 3; i += 1) state.addMilestone();

    expect(state.form!.milestones[0]!.questions).toHaveLength(LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX);
    expect(state.form!.milestones).toHaveLength(LIMITS.OBSERVATION_MILESTONES_MAX);
  });

  it("only shows the errors of fields the person has reached", () => {
    const state = opened();
    const milestone = state.form!.milestones[0]!;
    const question = milestone.questions[0]!;

    expect(state.visibleErrors.questions).toEqual({});
    state.setQuestion(milestone.uid, question.uid, "");

    expect(Object.keys(state.visibleErrors.questions)).toEqual([question.uid]);
    expect(state.visibleErrors.milestones).toEqual({});
  });
});
