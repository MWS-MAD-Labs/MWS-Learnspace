import { approveMtssDecision, fetchMtssCaseDecisions, proposeMtssDecision, rejectMtssDecision, withdrawMtssDecision } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssDecisionCopy, ToastMessage } from "#lib/constants/copy.ts";
import type { MtssDecisionType } from "#lib/constants/mtss.ts";
import { decisionOptions, emptyProposeForm, hasErrors, proposeBody, proposeErrors, type ProposeForm } from "#lib/utils/mtss.ts";
import type { MtssCase, MtssDecision } from "#lib/validation/mtss.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

type Change = Awaited<ReturnType<typeof approveMtssDecision>>;

// State of the decisions of one case: what was decided, the form that proposes a decision, and what a manager or the proposer does
// with one that waits. A decision that is approved changes the case, so the case is read again after every change.
export class MtssDecisionsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<MtssDecision[]>([]);
  // The proposal.
  form = $state<ProposeForm | null>(null);
  touched = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  // The decision a manager is refusing, with the reason being written.
  refusing = $state<MtssDecision | null>(null);
  note = $state("");
  noteTouched = $state(false);
  busy = $state<string | null>(null);

  constructor(
    private readonly caseOf: () => MtssCase | null,
    private readonly reloadCase: () => Promise<void>,
    private readonly today: () => string,
  ) {}

  get options() {
    return decisionOptions(this.caseOf()?.tier ?? null);
  }

  get errors() {
    return this.form ? proposeErrors(this.form, this.today()) : {};
  }

  readonly canSend = $derived(this.form !== null && !hasErrors(this.errors) && !this.saving);
  readonly noteError = $derived(this.noteTouched && this.note.trim() === "" ? MtssDecisionCopy.ERROR_NOTE : undefined);
  readonly canRefuse = $derived(this.refusing !== null && this.note.trim() !== "" && !this.saving);

  async load() {
    const id = this.caseOf()?.id;
    if (!id) return;
    const result = await fetchMtssCaseDecisions(id);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data;
    this.status = LoadStatus.OK;
  }

  // After any change: the decisions and the case as the server now has them.
  async #refresh() {
    await Promise.all([this.load(), this.reloadCase()]);
  }

  // What a change came to, shown the same way for every action. True when it went through.
  async #settle(result: Change, done: MtssDecisionCopy): Promise<boolean> {
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(done);
        await this.#refresh();
        return true;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        this.refusal = result.message;
        toast.error(result.message);
        await this.#refresh();
        return false;
      case LoadStatus.REDIRECTING:
        return false;
      default:
        toast.error(ToastMessage.FAILED);
        return false;
    }
  }

  openPropose() {
    if (!this.caseOf()?.can_propose) return;
    this.form = emptyProposeForm();
    this.touched = false;
    this.refusal = null;
  }

  closePropose() {
    if (this.saving) return;
    this.form = null;
    this.refusal = null;
  }

  setType(type: MtssDecisionType) {
    if (!this.form) return;
    // A review day and a reason are asked for by the kind of decision, so the other is left out.
    this.form = { ...this.form, type, review: "", closure: "" };
    this.touched = true;
    this.refusal = null;
  }

  set(field: "rationale" | "review" | "closure", value: string) {
    if (!this.form) return;
    this.form = { ...this.form, [field]: value };
    this.touched = true;
    this.refusal = null;
  }

  async send() {
    const item = this.caseOf();
    if (!this.form || !item) return;
    this.touched = true;
    const body = proposeBody(this.form);
    if (!this.canSend || !body) return;
    this.saving = true;
    const result = await proposeMtssDecision(item.id, body);
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      this.form = null;
      toast.success(MtssDecisionCopy.PROPOSED_TOAST);
      await this.#refresh();
    } else if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) {
      this.refusal = result.message;
      if (result.status === LoadStatus.CONFLICT) await this.#refresh();
    } else if (result.status !== LoadStatus.REDIRECTING) {
      toast.error(ToastMessage.FAILED);
    }
  }

  async approve(decision: MtssDecision) {
    if (this.busy !== null || !decision.can_decide) return;
    const sure = await confirm.ask({ title: MtssDecisionCopy.APPROVE_TITLE, message: MtssDecisionCopy.APPROVE_MESSAGE, confirmLabel: MtssDecisionCopy.APPROVE });
    if (!sure) return;
    this.busy = decision.id;
    const result = await approveMtssDecision(decision.id, { expected_version: decision.version });
    this.busy = null;
    await this.#settle(result, MtssDecisionCopy.APPROVED_TOAST);
  }

  async withdraw(decision: MtssDecision) {
    if (this.busy !== null || !decision.can_withdraw) return;
    const sure = await confirm.ask({ title: MtssDecisionCopy.WITHDRAW_TITLE, message: MtssDecisionCopy.WITHDRAW_MESSAGE, confirmLabel: MtssDecisionCopy.WITHDRAW });
    if (!sure) return;
    this.busy = decision.id;
    const result = await withdrawMtssDecision(decision.id, { expected_version: decision.version });
    this.busy = null;
    await this.#settle(result, MtssDecisionCopy.WITHDRAWN_TOAST);
  }

  openRefuse(decision: MtssDecision) {
    if (!decision.can_decide) return;
    this.refusing = decision;
    this.note = "";
    this.noteTouched = false;
    this.refusal = null;
  }

  closeRefuse() {
    if (this.saving) return;
    this.refusing = null;
    this.refusal = null;
  }

  setNote(value: string) {
    this.note = value;
    this.noteTouched = true;
    this.refusal = null;
  }

  async refuse() {
    const decision = this.refusing;
    if (!decision) return;
    this.noteTouched = true;
    if (!this.canRefuse) return;
    this.saving = true;
    const result = await rejectMtssDecision(decision.id, { note: this.note.trim(), expected_version: decision.version });
    this.saving = false;
    if (await this.#settle(result, MtssDecisionCopy.REJECTED_TOAST)) this.refusing = null;
  }
}
