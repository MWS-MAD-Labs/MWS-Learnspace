import { SvelteSet } from "svelte/reactivity";
import { approveNarratives, fetchNarrativesWaiting } from "#lib/api/class-narrative-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { NarrativeApprovalText } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { approvalKey, approveMessage } from "#lib/utils/narrative-approvals.ts";
import type { WaitingNarrative } from "#lib/validation/class-narrative.ts";

// The narratives of every class waiting for this reviewer, chosen and approved together. Each is approved on its own on the server; one that cannot be
// yet stays in the list with why.
export class NarrativeApprovalsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  isReviewer = $state(false);
  items = $state<WaitingNarrative[]>([]);
  // Why a narrative chosen last time was not approved, by its key.
  failures = $state<Record<string, string>>({});
  working = $state(false);
  readonly selected = new SvelteSet<string>();

  async load() {
    const result = await fetchNarrativesWaiting();
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.isReviewer = result.data.is_reviewer;
    this.items = result.data.items;
    const keys = new Set(this.items.map(approvalKey));
    for (const key of [...this.selected]) if (!keys.has(key)) this.selected.delete(key);
    this.status = LoadStatus.OK;
  }

  toggle(key: string) {
    if (this.selected.has(key)) this.selected.delete(key);
    else this.selected.add(key);
  }

  get allSelected() {
    return this.items.length > 0 && this.items.every((item) => this.selected.has(approvalKey(item)));
  }

  toggleAll() {
    if (this.allSelected) this.selected.clear();
    else for (const item of this.items.slice(0, LIMITS.NARRATIVE_BATCH_MAX)) this.selected.add(approvalKey(item));
  }

  // Nothing chosen, or more than one request takes, approves nothing.
  get canApprove() {
    return !this.working && this.selected.size > 0 && this.selected.size <= LIMITS.NARRATIVE_BATCH_MAX;
  }

  async approveSelected() {
    if (!this.canApprove) return;
    const chosen = this.items.filter((item) => this.selected.has(approvalKey(item)));
    if (!(await confirm.ask({ title: NarrativeApprovalText.CONFIRM_TITLE, message: approveMessage(chosen.length), confirmLabel: NarrativeApprovalText.APPROVE }))) return;
    this.working = true;
    const result = await approveNarratives(chosen.map((item) => ({ class_id: item.class.id, kind: item.kind, key: item.key, expected_version: item.version })));
    this.working = false;
    if (result.status !== LoadStatus.OK) {
      toast.error("message" in result ? result.message : NarrativeApprovalText.FAILED);
      return;
    }
    const failed = result.data.filter((row) => !row.approved);
    this.failures = Object.fromEntries(failed.map((row) => [approvalKey({ class: { id: row.class_id }, kind: row.kind, key: row.key }), row.error ?? NarrativeApprovalText.FAILED]));
    const done = result.data.length - failed.length;
    if (done > 0) toast.success(`${done} ${done === 1 ? NarrativeApprovalText.APPROVED_ONE : NarrativeApprovalText.APPROVED_MANY}`);
    if (failed.length > 0) toast.error(`${failed.length} ${failed.length === 1 ? NarrativeApprovalText.NOT_APPROVED_ONE : NarrativeApprovalText.NOT_APPROVED_MANY}`);
    this.selected.clear();
    await this.load();
  }
}

// One list for the switch of the Classes page and the list itself.
export const narrativeApprovals = new NarrativeApprovalsState();
