import { fetchIepWeekNarrative, saveIepWeekNarrative } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
import { IepBoardMode } from "#lib/constants/iep.ts";
import { canAddNarrativeGroup, narrativeSavedRows, canRemoveNarrativeGroup, hasNarrativeEntries, isNarrativeFilled, namedGroups, narrativeProblems, narrativeRequest, newNarrativeGroup, withNarrativeStudents, withPointRow, withRest } from "#lib/utils/iep-week-narrative.ts";
import type { IepWeekNarrative, IepWeekNarrativeGroup } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { Baseline } from "./baseline.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The words about one week written once for groups of the students of the SE teacher.
export class IepWeekNarrativeState {
  // Called once the words were saved, so the table of the week counts them.
  onsaved: () => void = () => {};
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepWeekNarrative | null>(null);
  groups = $state<IepWeekNarrativeGroup[]>([]);
  // Which groups are shown: the one of everyone, or the named ones. What is written in the other stays and is sent.
  mode = $state<IepBoardMode>(IepBoardMode.EVERYONE);
  // The saved words are read as a table; the form is open to write for the first time or to change them.
  editing = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  saved = $state(false);
  // The words of the week before, read as an example for the ones being written; nothing of them is copied.
  previous = $state<{ status: LoadStatus; rows: ReturnType<typeof narrativeSavedRows> } | null>(null);
  #week = "";
  #request = 0;
  #next = 1;
  readonly #baseline = new Baseline(() => narrativeRequest(this.groups));

  readonly shown = $derived(this.mode === IepBoardMode.EVERYONE ? this.groups.filter((group) => group.is_rest) : namedGroups(this.groups));
  readonly canRemoveGroup = $derived(canRemoveNarrativeGroup(this.groups));
  readonly hasEntries = $derived(hasNarrativeEntries(this.groups));
  readonly savedRows = $derived(narrativeSavedRows(this.data));
  readonly viewing = $derived(this.savedRows.length > 0 && !this.editing);
  readonly problems = $derived(narrativeProblems(this.groups));
  readonly canSave = $derived(!this.saving && this.#baseline.dirty && this.problems.length === 0);

  async load(week: string) {
    this.#week = week;
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    this.saved = false;
    const result = await fetchIepWeekNarrative(week);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.groups = this.#withNamed(withPointRow(withRest(result.data.groups)));
    this.#baseline.reset();
    this.status = LoadStatus.OK;
  }

  async loadPrevious(week: string) {
    this.previous = { status: LoadStatus.LOADING, rows: [] };
    const result = await fetchIepWeekNarrative(week);
    this.previous = result.status === LoadStatus.OK ? { status: LoadStatus.OK, rows: narrativeSavedRows(result.data) } : { status: result.status, rows: [] };
  }

  // The named groups are at least one, so there is a place to write for the first group.
  #withNamed(groups: IepWeekNarrativeGroup[]) {
    return namedGroups(groups).length > 0 ? groups : [...groups, newNarrativeGroup(`group-${this.#next++}`, false)];
  }

  edit() {
    this.editing = true;
    this.mode = this.groups.find((group) => group.is_rest && isNarrativeFilled(group)) || namedGroups(this.groups).every((group) => !isNarrativeFilled(group)) ? IepBoardMode.EVERYONE : IepBoardMode.GROUPS;
  }

  // Puts back what is saved.
  cancel() {
    this.groups = this.#withNamed(withPointRow(withRest(this.data?.groups ?? [])));
    this.#baseline.reset();
    this.refusal = null;
    this.editing = false;
  }

  setMode(mode: IepBoardMode) {
    this.mode = mode;
  }

  async reset() {
    if (!this.hasEntries) return;
    const sure = await confirm.ask({ title: IepWeekNarrativeText.RESET_TITLE, message: IepWeekNarrativeText.RESET_MESSAGE, confirmLabel: IepWeekNarrativeText.RESET });
    if (!sure) return;
    this.saved = false;
    this.groups = [newNarrativeGroup("rest", true), newNarrativeGroup(`group-${this.#next++}`, false)];
    this.mode = IepBoardMode.EVERYONE;
  }

  options(key: string) {
    const taken = new Set(this.groups.filter((group) => group.key !== key && !group.is_rest).flatMap((group) => group.student_ids));
    return (this.data?.students ?? []).filter((student) => !student.locked && !taken.has(student.id)).map((student) => ({ value: student.id, label: student.full_name }));
  }

  restCount() {
    const named = new Set(this.groups.filter((group) => !group.is_rest).flatMap((group) => group.student_ids));
    return (this.data?.students ?? []).filter((student) => !student.locked && !named.has(student.id)).length;
  }

  addGroup() {
    if (canAddNarrativeGroup(this.groups)) this.groups = [...this.groups, newNarrativeGroup(`group-${this.#next++}`, false)];
  }

  removeGroup(key: string) {
    if (this.canRemoveGroup) this.groups = this.groups.filter((group) => group.key !== key || group.is_rest);
  }

  setStudents(key: string, ids: readonly string[]) {
    this.groups = withNarrativeStudents(this.groups, key, ids);
  }

  set(key: string, field: "response_outcome" | "strengths" | "challenges" | "special_note" | "observation", value: string) {
    this.saved = false;
    this.groups = this.groups.map((group) => (group.key === key ? { ...group, [field]: field === "special_note" && value === "" ? null : value } : group));
  }

  setPoints(key: string, points: string[]) {
    this.saved = false;
    this.groups = this.groups.map((group) => (group.key === key ? { ...group, home_school_points: points } : group));
  }

  setRecommendations(key: string, points: string[]) {
    this.saved = false;
    this.groups = this.groups.map((group) => (group.key === key ? { ...group, recommendations: points } : group));
  }

  async save() {
    if (!this.canSave || !this.data) return;
    this.saving = true;
    this.refusal = null;
    const result = await saveIepWeekNarrative(this.#week, this.data.version, narrativeRequest(this.groups));
    this.saving = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepWeekNarrativeText.SAVE_FAILED;
      toast.error(this.refusal);
      return;
    }
    this.data = result.data;
    this.groups = this.#withNamed(withPointRow(withRest(result.data.groups)));
    this.#baseline.reset();
    this.saved = true;
    this.editing = false;
    toast.success(IepWeekNarrativeText.SAVED);
    this.onsaved();
  }
}
