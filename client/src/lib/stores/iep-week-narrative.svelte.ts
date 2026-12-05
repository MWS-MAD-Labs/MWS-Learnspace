import { fetchIepWeekNarrative, saveIepWeekNarrative } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekNarrativeText } from "#lib/constants/copy.ts";
import { canAddNarrativeGroup, narrativeProblems, narrativeRequest, newNarrativeGroup, withNarrativeStudents, withRest } from "#lib/utils/iep-week-narrative.ts";
import type { IepWeekNarrative, IepWeekNarrativeGroup } from "#lib/validation/iep.ts";
import { Baseline } from "./baseline.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The words about one week written once for groups of the students of the SE teacher.
export class IepWeekNarrativeState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepWeekNarrative | null>(null);
  groups = $state<IepWeekNarrativeGroup[]>([]);
  saving = $state(false);
  refusal = $state<string | null>(null);
  saved = $state(false);
  #week = "";
  #request = 0;
  #next = 1;
  readonly #baseline = new Baseline(() => this.groups);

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
    this.groups = withRest(result.data.groups);
    this.#baseline.reset();
    this.status = LoadStatus.OK;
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
    this.groups = this.groups.filter((group) => group.key !== key || group.is_rest);
  }

  setStudents(key: string, ids: readonly string[]) {
    this.groups = withNarrativeStudents(this.groups, key, ids);
  }

  set(key: string, field: "response_outcome" | "strengths" | "challenges" | "special_note", value: string) {
    this.saved = false;
    this.groups = this.groups.map((group) => (group.key === key ? { ...group, [field]: field === "special_note" && value === "" ? null : value } : group));
  }

  setPoints(key: string, points: string[]) {
    this.saved = false;
    this.groups = this.groups.map((group) => (group.key === key ? { ...group, home_school_points: points } : group));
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
    this.groups = withRest(result.data.groups);
    this.#baseline.reset();
    this.saved = true;
    toast.success(IepWeekNarrativeText.SAVED);
  }
}
