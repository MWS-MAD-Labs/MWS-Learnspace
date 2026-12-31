import { decideIepWeekReview } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekSendText } from "#lib/constants/copy.ts";
import type { Evidence } from "#lib/validation/iep-evidence.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";
import { attention } from "./attention.svelte.ts";

// The decision of a reviewer on one week of one student: approved, or sent back with the reason. `ondecided` reads the week again.
export class IepWeekDecisionState {
  asking = $state(false);
  note = $state("");
  deciding = $state(false);
  refusal = $state<string | null>(null);

  readonly canSendBack = $derived(!this.deciding && this.note.trim() !== "");

  constructor(private readonly ondecided: () => Promise<void> | void) {}

  openRevise() {
    this.note = "";
    this.refusal = null;
    this.asking = true;
  }

  closeRevise() {
    this.asking = false;
  }

  async approve(week: Evidence) {
    if (this.deciding) return;
    if (!(await confirm.ask({ title: IepWeekSendText.APPROVE_TITLE, message: IepWeekSendText.APPROVE_ONE_MESSAGE, confirmLabel: IepWeekSendText.APPROVE }))) return;
    await this.#decide(week, "APPROVE", IepWeekSendText.APPROVED_DONE);
  }

  async sendBack(week: Evidence) {
    if (this.canSendBack) await this.#decide(week, "REVISE", IepWeekSendText.REVISED_DONE, this.note.trim());
  }

  async #decide(week: Evidence, decision: "APPROVE" | "REVISE", done: string, note?: string) {
    this.deciding = true;
    this.refusal = null;
    const result = await decideIepWeekReview(week.week_starting, [week.student.id], decision, note);
    this.deciding = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepWeekSendText.DECIDE_FAILED;
      toast.error(this.refusal);
      return;
    }
    this.asking = false;
    // Another reviewer was first: the week read again shows what they decided.
    if (result.data.done.length > 0) toast.success(done);
    else toast.info(IepWeekSendText.ALREADY_DECIDED);
    attention.again();
    await this.ondecided();
  }
}
