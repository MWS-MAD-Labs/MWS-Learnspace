import { IepRevisionTarget } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { IepReportState } from "./iep-report.svelte.ts";

export type RevisionDraftItem = { target: IepRevisionTarget; ref: string | null; comment: string };

// Where a field is told: its target, and which one of its kind when there are several (a goal, a point, a photo).
export const revisionKey = (target: IepRevisionTarget, ref: string | null | undefined) => `${target}:${ref ?? ""}`;

// State of the week looked at as a review: the fields the coordinator flagged with what to put right, and a general note. Sent as one revision of
// the weekly report, which opens the week again for the teacher.
export class IepRevisionDraftState {
  items = $state<Record<string, RevisionDraftItem>>({});
  note = $state("");
  active = $state(false);

  readonly maxComment = LIMITS.IEP_REVISION_ITEM_MAX;
  readonly maxNote = LIMITS.IEP_REPORT_COMMENT_MAX;

  constructor(private readonly report: () => IepReportState | null) {}

  get list(): RevisionDraftItem[] {
    return Object.values(this.items);
  }

  get count(): number {
    return this.list.length;
  }

  has(target: IepRevisionTarget, ref: string | null | undefined): boolean {
    return revisionKey(target, ref) in this.items;
  }

  commentOf(target: IepRevisionTarget, ref: string | null | undefined): string {
    return this.items[revisionKey(target, ref)]?.comment ?? "";
  }

  flag(target: IepRevisionTarget, ref: string | null | undefined) {
    const key = revisionKey(target, ref);
    this.items[key] = this.items[key] ?? { target, ref: ref ?? null, comment: "" };
  }

  unflag(target: IepRevisionTarget, ref: string | null | undefined) {
    delete this.items[revisionKey(target, ref)];
  }

  setComment(target: IepRevisionTarget, ref: string | null | undefined, comment: string) {
    const key = revisionKey(target, ref);
    if (this.items[key]) this.items[key].comment = comment.slice(0, this.maxComment);
  }

  setNote(value: string) {
    this.note = value.slice(0, this.maxNote);
  }

  // A flagged field says what to put right. The general note alone is a revision too, and so are flags alone.
  get canSend(): boolean {
    const report = this.report();
    if (!report?.report?.can_review || report.saving) return false;
    return (this.count > 0 || this.note.trim() !== "") && this.list.every((item) => item.comment.trim() !== "");
  }

  reset() {
    this.items = {};
    this.note = "";
  }

  // Sends the revision. True once it was sent, so the page leaves the review.
  async send(): Promise<boolean> {
    const report = this.report();
    if (!report || !this.canSend) return false;
    const sent = await report.requestItems(
      this.list.map((item) => ({ target: item.target, ...(item.ref === null ? {} : { ref: item.ref }), comment: item.comment.trim() })),
      this.note.trim(),
    );
    if (sent) this.reset();
    return sent;
  }
}
