import { decideIepNarrative, fetchIepNarrative, fetchIepNarrativeReviews, markIepNarrativeDone, reopenIepNarrative, saveIepNarrativeSection } from "#lib/api/iep-report-narrative-api.ts";
import { fetchReport } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepNarrativeCommand, IepNarrativePart, IepNarrativeStatus, IepNarrativeText } from "#lib/constants/iep-report-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { isEmptyValue, problemOf, textOf, valueOf } from "#lib/utils/iep-report-narrative.ts";
import type { ChangeResult } from "#lib/api/change-result.ts";
import type { IepNarrative, IepNarrativeReview } from "#lib/validation/iep-report-narrative.ts";
import { attention } from "./attention.svelte.ts";

export type GoalRow = { id: string; label: string };

// The narrative of one IEP report: the text of each card kept as a draft until saved, and what the person may do with it as a whole.
export class IepNarrativeState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  narrative = $state<IepNarrative | null>(null);
  reviews = $state<IepNarrativeReview[]>([]);
  goals = $state<GoalRow[]>([]);
  drafts = $state<Record<string, string>>({});
  // The notes of the goals of a Mid Semester report, by goal.
  notes = $state<Record<string, string>>({});
  working = $state<string | null>(null);
  asking = $state(false);
  comment = $state("");
  readonly maxComment = LIMITS.IEP_REPORT_COMMENT_MAX;
  #taken = $state<Record<string, string>>({});

  constructor(private readonly reportId: string) {}

  async load() {
    const [narrative, reviews, report] = await Promise.all([fetchIepNarrative(this.reportId), fetchIepNarrativeReviews(this.reportId), fetchReport(this.reportId)]);
    if (narrative.status !== LoadStatus.OK) {
      this.status = narrative.status;
      return;
    }
    this.reviews = reviews.status === LoadStatus.OK ? reviews.data : [];
    this.goals = report.status === LoadStatus.OK ? report.data.current.snapshot.goals.map((goal) => ({ id: goal.goal_id, label: `Goal ${goal.goal_number ?? ""} ${goal.goal_text}`.replace(/\s+/g, " ").trim() })) : [];
    this.take(narrative.data);
    this.status = LoadStatus.OK;
  }

  private take(narrative: IepNarrative) {
    this.narrative = narrative;
    this.drafts = Object.fromEntries(narrative.sections.map((row) => [row.part, textOf(row.part as IepNarrativePart, row.value)]));
    const notes = narrative.sections.find((row) => row.part === IepNarrativePart.GOAL_NOTES)?.value;
    this.notes = Object.fromEntries((Array.isArray(notes) ? notes : []).map((row: { goal_id: string; text: string }) => [row.goal_id, row.text]));
    this.#taken = { ...this.drafts, [IepNarrativePart.GOAL_NOTES]: JSON.stringify(this.notes) };
  }

  section(part: IepNarrativePart) {
    return this.narrative?.sections.find((row) => row.part === part);
  }

  text(part: IepNarrativePart) {
    return this.drafts[part] ?? "";
  }

  setText(part: IepNarrativePart, text: string) {
    if (this.section(part)?.can_write) this.drafts[part] = text;
  }

  setNote(goalId: string, text: string) {
    if (this.section(IepNarrativePart.GOAL_NOTES)?.can_write) this.notes[goalId] = text;
  }

  // What the server is given for a card.
  private value(part: IepNarrativePart): unknown {
    if (part === IepNarrativePart.GOAL_NOTES) return Object.entries(this.notes).map(([goal_id, text]) => ({ goal_id, text: text.trim() })).filter((row) => row.text.length > 0);
    return valueOf(part, this.text(part));
  }

  changed(part: IepNarrativePart) {
    return part === IepNarrativePart.GOAL_NOTES ? JSON.stringify(this.notes) !== this.#taken[part] : this.text(part) !== this.#taken[part];
  }

  problem(part: IepNarrativePart) {
    return part === IepNarrativePart.GOAL_NOTES ? null : problemOf(part, this.text(part));
  }

  canSave(part: IepNarrativePart) {
    return !!this.section(part)?.can_write && this.changed(part) && this.problem(part) === null && this.working === null;
  }

  // A card is marked done only when saved and not empty.
  canDone(part: IepNarrativePart) {
    const row = this.section(part);
    return !!row?.can_write && !this.changed(part) && !isEmptyValue(part, row.value) && this.working === null;
  }

  get progress() {
    const rows = this.narrative?.sections ?? [];
    return { done: rows.filter((row) => row.done).length, total: rows.length };
  }

  get canRequestRevision() {
    return this.comment.trim().length > 0 && this.working === null;
  }

  private settle(result: ChangeResult<IepNarrative>, said: string) {
    if (result.status === LoadStatus.OK) {
      this.take(result.data);
      toast.success(said);
      attention.again();
      return true;
    }
    toast.error("message" in result ? result.message : IepNarrativeText.FAILED);
    return false;
  }

  async save(part: IepNarrativePart) {
    const row = this.section(part);
    if (!row || !this.canSave(part)) return;
    this.working = part;
    this.settle(await saveIepNarrativeSection(this.reportId, part, { expected_version: row.version, value: this.value(part) }), IepNarrativeText.SAVED);
    this.working = null;
  }

  async done(part: IepNarrativePart) {
    const row = this.section(part);
    if (!row || !this.canDone(part)) return;
    this.working = part;
    const result = await markIepNarrativeDone(this.reportId, part, row.version);
    if (this.settle(result, IepNarrativeText.MARK_DONE)) await this.refreshReviews();
    this.working = null;
  }

  async reopen(part: IepNarrativePart) {
    this.working = part;
    if (this.settle(await reopenIepNarrative(this.reportId, part), IepNarrativeText.REOPEN)) await this.refreshReviews();
    this.working = null;
  }

  private async refreshReviews() {
    const reviews = await fetchIepNarrativeReviews(this.reportId);
    if (reviews.status === LoadStatus.OK) this.reviews = reviews.data;
  }

  private async decide(command: IepNarrativeCommand, comment: string) {
    if (!this.narrative) return false;
    this.working = command;
    const ok = this.settle(await decideIepNarrative(this.reportId, { command, comment, expected_version: this.narrative.version }), command === IepNarrativeCommand.APPROVE ? "Approved." : "Sent back.");
    if (ok) await this.refreshReviews();
    this.working = null;
    return ok;
  }

  approve = () => this.decide(IepNarrativeCommand.APPROVE, "");

  openRevision() {
    this.comment = "";
    this.asking = true;
  }

  closeRevision() {
    this.asking = false;
  }

  setComment(value: string) {
    this.comment = value.slice(0, this.maxComment);
  }

  async requestRevision() {
    if (!this.canRequestRevision) return;
    if (await this.decide(IepNarrativeCommand.REQUEST_REVISION, this.comment.trim())) this.asking = false;
  }

  get editable() {
    return this.narrative?.status === IepNarrativeStatus.DRAFT || this.narrative?.status === IepNarrativeStatus.REVISION_REQUESTED;
  }
}
