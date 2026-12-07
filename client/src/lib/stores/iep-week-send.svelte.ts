import { decideIepWeekReview, fetchIepWeekReview, fetchIepWeekSend, sendIepWeek } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekSendText } from "#lib/constants/copy.ts";
import { canSendWeek, inReview } from "#lib/utils/iep-week-send.ts";
import type { IepWeekSendRow } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The week of the SE teacher as it stands, and the one button that sends the students that are ready; for the coordinator (`review`), the week of
// every student, with what to decide on the ones in review.
export class IepWeekSendState {
  readonly review: boolean;
  revising = $state<IepWeekSendRow | null>(null);
  note = $state("");
  deciding = $state(false);

  constructor(review = false) {
    this.review = review;
  }

  status = $state<LoadStatus>(LoadStatus.LOADING);
  rows = $state<IepWeekSendRow[]>([]);
  sending = $state(false);
  refusal = $state<string | null>(null);
  #week = "";
  #request = 0;

  readonly canSend = $derived(canSendWeek(this.rows, this.sending));
  readonly waiting = $derived(inReview(this.rows));
  readonly canApproveAll = $derived(!this.deciding && this.waiting.length > 0);
  readonly canSendBack = $derived(!this.deciding && this.note.trim() !== "");

  async load(week: string) {
    this.#week = week;
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = this.review ? await fetchIepWeekReview(week) : await fetchIepWeekSend(week);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.rows = result.data.items;
    this.status = LoadStatus.OK;
  }

  async send() {
    if (!this.canSend) return;
    const sure = await confirm.ask({ title: IepWeekSendText.CONFIRM_TITLE, message: IepWeekSendText.CONFIRM_MESSAGE, confirmLabel: IepWeekSendText.CONFIRM });
    if (!sure) return;
    this.sending = true;
    this.refusal = null;
    const result = await sendIepWeek(this.#week);
    this.sending = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepWeekSendText.SEND_FAILED;
      toast.error(this.refusal);
      return;
    }
    toast.success(IepWeekSendText.SENT);
    await this.load(this.#week);
  }

  async approve(rows: readonly IepWeekSendRow[]) {
    if (this.deciding || rows.length === 0) return;
    const sure = await confirm.ask({ title: IepWeekSendText.APPROVE_TITLE, message: `${IepWeekSendText.APPROVE_MESSAGE} (${rows.length})`, confirmLabel: IepWeekSendText.APPROVE });
    if (!sure) return;
    await this.#decide(rows, "APPROVE", IepWeekSendText.APPROVED_DONE);
  }

  openRevise(row: IepWeekSendRow) {
    this.revising = row;
    this.note = "";
    this.refusal = null;
  }

  closeRevise() {
    this.revising = null;
  }

  async sendBack() {
    const row = this.revising;
    if (!row || !this.canSendBack) return;
    if (await this.#decide([row], "REVISE", IepWeekSendText.REVISED_DONE, this.note.trim())) this.revising = null;
  }

  async #decide(rows: readonly IepWeekSendRow[], decision: "APPROVE" | "REVISE", done: string, note?: string): Promise<boolean> {
    this.deciding = true;
    this.refusal = null;
    const result = await decideIepWeekReview(this.#week, rows.map((row) => row.student.id), decision, note);
    this.deciding = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepWeekSendText.DECIDE_FAILED;
      toast.error(this.refusal);
      return false;
    }
    const passed = result.data.skipped.length;
    toast.success(passed > 0 ? `${done} ${passed} ${IepWeekSendText.PASSED_OVER}.` : done);
    await this.load(this.#week);
    return true;
  }
}
