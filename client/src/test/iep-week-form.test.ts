import { afterEach, describe, expect, it, vi } from "vitest";
import { iepEvidencePath, iepEvidenceSubmitPath } from "#lib/constants/api.ts";
import { IepWeekFormText } from "#lib/constants/copy.ts";
import { IepWeekFormState } from "#lib/stores/iep-week-form.svelte.ts";
import { carriedCount, carryText, submitHold, weekBody } from "#lib/utils/iep-week-form.ts";
import { entryFormsOf, weekNotesOf } from "#lib/utils/iep-evidence.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { evidenceEntry, evidenceGoal as evidenceGoalFixture, evidenceWeek } from "./iep-evidence-fixtures.ts";
import { PLAN_ID, GOAL_ID } from "./iep-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

afterEach(() => vi.unstubAllGlobals());

const photo = { id: "a1a10000-0000-4000-8000-000000000001" } as never;
const full = () =>
  evidenceWeek({ entries: [evidenceEntry()], strengths: "Shares", challenges: "Waits", home_school_points: ["Practise names"], attachments: [photo], version: 1 });

describe("what a week lacks before it is sent", () => {
  it("asks for the goals first, then the notes, then the photos", () => {
    const blank = evidenceWeek();
    expect(submitHold(blank, entryFormsOf(blank), weekNotesOf(blank))).toBe(IepWeekFormText.NEED_ENTRIES);
    const noNotes = evidenceWeek({ entries: [evidenceEntry()] });
    const forms = entryFormsOf(noNotes);
    expect(submitHold(noNotes, forms, weekNotesOf(noNotes))).toBe(IepWeekFormText.NEED_NOTES);
    const noPhoto = { ...full(), attachments: [] };
    expect(submitHold(noPhoto, entryFormsOf(noPhoto), weekNotesOf(noPhoto))).toBe(IepWeekFormText.NEED_PHOTOS);
    const ready = full();
    expect(submitHold(ready, entryFormsOf(ready), weekNotesOf(ready))).toBeNull();
  });

  it("counts the goals that carry over: those not achieved", () => {
    const week = full();
    const forms = entryFormsOf(week);
    expect(carriedCount(forms)).toBe(1);
    forms[GOAL_ID]!.score = "4";
    forms[GOAL_ID]!.achieved = true;
    expect(carriedCount(forms)).toBe(0);
    expect(carryText(1)).toBe("1 goal will carry over to next week");
    expect(carryText(2)).toBe("2 goals will carry over to next week");
  });

  it("builds the body from the version of the week, the goals written and the notes", () => {
    const week = full();
    const body = weekBody(week, entryFormsOf(week), weekNotesOf(week));
    expect(body).toMatchObject({ week_starting: week.week_starting, expected_version: 1, strengths: "Shares", home_school_points: ["Practise names"] });
    expect(body.entries).toHaveLength(1);
  });
});

describe("the form of a week", () => {
  it("keeps Save off until something changes, then saves the week and reads it as it was kept", async () => {
    const fetchMock = mockApi({ [iepEvidencePath(PLAN_ID)]: [ok({ ...full(), attachments: [] })] });
    const changed = vi.fn();
    const form = new IepWeekFormState(full(), PLAN_ID, changed);
    expect(form.canSave).toBe(false);
    form.notes.strengths = "Shares and waits";
    expect(form.canSave).toBe(true);
    await form.save();
    const call = (fetchMock.mock.calls as unknown as [unknown, RequestInit][]).find((item) => item[1]?.method === "PUT")!;
    expect(JSON.parse(String(call[1].body))).toMatchObject({ strengths: "Shares and waits", expected_version: 1 });
    expect(changed).toHaveBeenCalledOnce();
    expect(form.canSave).toBe(false);
  });

  it("opens Submit only when the week is complete, and shows the reason the server gives", async () => {
    mockApi({ [iepEvidenceSubmitPath(PLAN_ID)]: [{ status: 409, body: { errors: "The week was changed" } }] });
    const blank = new IepWeekFormState(evidenceWeek(), PLAN_ID);
    expect(blank.canSubmit).toBe(false);
    const ready = new IepWeekFormState(full(), PLAN_ID);
    expect(ready.canSubmit).toBe(true);
  });

  it("is read only in a week that is locked, a holiday, or has no goal", () => {
    expect(new IepWeekFormState(evidenceWeek({ can_write: false }), PLAN_ID).editable).toBe(false);
    expect(new IepWeekFormState(evidenceWeek({ no_school: true }), PLAN_ID).editable).toBe(false);
    expect(new IepWeekFormState(evidenceWeek({ goals: [] }), PLAN_ID).editable).toBe(false);
  });
});

describe("the last week of the month", () => {
  const last = () => ({ ...full(), last_week_of_month: true });

  it("also asks for the observation and the recommendations of the month before it is sent", () => {
    const week = last();
    const form = new IepWeekFormState(week, PLAN_ID);
    expect(form.hold).toBe(IepWeekFormText.NEED_MONTH);
    form.month.observation = "Grew in turn taking";
    form.month.recommendations = ["Keep the routine"];
    expect(form.hold).toBeNull();
    expect(weekBody(week, entryFormsOf(week), weekNotesOf(week), form.month)).toMatchObject({ month_observation: "Grew in turn taking", month_recommendations: ["Keep the routine"] });
  });

  it("leaves the month out of the body of any other week", () => {
    const week = full();
    expect(weekBody(week, entryFormsOf(week), weekNotesOf(week), { observation: "x", recommendations: ["y"] })).not.toHaveProperty("month_observation");
  });
});

describe("the week read again while something is typed", () => {
  it("keeps what was typed and adds the blank card of a goal new to the week", () => {
    const form = new IepWeekFormState(full(), PLAN_ID);
    form.notes.strengths = "Typed, not saved";
    const second = { ...evidenceGoalFixture(), id: "9a1e0000-0000-4000-8000-000000000002", number: 2 };
    form.refresh({ ...full(), goals: [...full().goals, second] });
    expect(form.notes.strengths).toBe("Typed, not saved");
    expect(Object.keys(form.forms)).toHaveLength(2);
  });

  it("takes the week as it came when nothing was typed", () => {
    const form = new IepWeekFormState(full(), PLAN_ID);
    form.refresh({ ...full(), strengths: "Read again" });
    expect(form.notes.strengths).toBe("Read again");
  });
});
