import { fetchIepScoreBoard, saveIepScores } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepScoringText } from "#lib/constants/copy.ts";
import { IepBoardMode } from "#lib/constants/iep.ts";
import { belowFloor, changedScores, draftOf, marksOf, withEveryone, withEveryoneMark, withMark, withStudentScore, type AchievedDraft, type ScoreDraft } from "#lib/utils/iep-scoring.ts";
import type { IepScoreGroup } from "#lib/validation/iep.ts";
import { toast } from "./toast.svelte.ts";

// The goals of one week the SE teacher scores, many students at once.
export class IepScoringState {
  // Called once the scores were saved, so the table of the week counts them.
  onsaved: () => void = () => {};
  status = $state<LoadStatus>(LoadStatus.LOADING);
  groups = $state<IepScoreGroup[]>([]);
  draft = $state<ScoreDraft>({});
  marks = $state<AchievedDraft>({});
  // Which boxes are shown: one score for everyone of a goal, or the students put in the box of each score. The draft is the same for both.
  mode = $state<IepBoardMode>(IepBoardMode.EVERYONE);
  saving = $state(false);
  refusal = $state<string | null>(null);
  saved = $state(false);
  #week = "";
  #request = 0;

  readonly changes = $derived(changedScores(this.groups, this.draft, this.marks));
  // Scores lower than the week before, kept from before the rule: they are put right before saving.
  readonly lowered = $derived(belowFloor(this.groups, this.draft).join(", "));
  readonly canSave = $derived(!this.saving && this.changes.length > 0 && this.lowered === "");

  async load(week: string) {
    this.#week = week;
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.saved = false;
    const result = await fetchIepScoreBoard(week);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.groups = result.data.groups;
    this.draft = draftOf(result.data.groups);
    this.marks = marksOf(result.data.groups);
    this.status = LoadStatus.OK;
  }

  setEveryone(group: IepScoreGroup, score: number | null) {
    this.saved = false;
    this.draft = withEveryone(group, this.draft, score);
  }

  setStudent(goalId: string, score: number | null) {
    this.saved = false;
    this.draft = withStudentScore(this.draft, goalId, score);
  }

  setMark(goalId: string, value: boolean) {
    this.saved = false;
    this.marks = withMark(this.marks, goalId, value);
  }

  setEveryoneMark(group: IepScoreGroup, value: boolean) {
    this.saved = false;
    this.marks = withEveryoneMark(group, this.draft, this.marks, value);
  }

  async save() {
    if (!this.canSave) return;
    this.saving = true;
    this.refusal = null;
    const result = await saveIepScores(this.#week, this.changes);
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepScoringText.SAVE_FAILED;
      toast.error(this.refusal);
      return;
    }
    await this.load(this.#week);
    this.saved = true;
    toast.success(IepScoringText.SAVED);
    this.onsaved();
  }
}
