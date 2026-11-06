import { approveAttendanceCorrection, cancelAttendanceCorrection, fetchAttendanceCorrections, markAttendanceCorrectionsSeen, rejectAttendanceCorrection } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { CorrectionQuery } from "#lib/constants/api.ts";
import { CorrectionScope, CorrectionView } from "#lib/constants/attendance.ts";
import { AttendanceRequestText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { AttendanceCorrection, AttendanceCorrectionList } from "#lib/validation/attendance.ts";
import { toast } from "./toast.svelte.ts";

export enum AttendanceRequestAction {
  APPROVE = "approve",
  REJECT = "reject",
}

export class AttendanceRequestsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<AttendanceCorrectionList | null>(null);
  view = $state<CorrectionView>(CorrectionView.PENDING);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  details = $state<AttendanceCorrection | null>(null);
  decision = $state<{ item: AttendanceCorrection; action: AttendanceRequestAction } | null>(null);
  note = $state("");
  noteTouched = $state(false);
  saving = $state(false);
  refusal = $state<string | null>(null);
  readonly scope: CorrectionScope;
  #request = 0;

  constructor(scope: CorrectionScope) {
    this.scope = scope;
  }

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);
  readonly noteError = $derived(this.decision?.action === AttendanceRequestAction.REJECT && this.noteTouched && this.note.trim() === "" ? AttendanceRequestText.NOTE_REQUIRED : null);
  readonly canDecide = $derived(this.decision !== null && !this.saving && (this.decision.action === AttendanceRequestAction.APPROVE || this.note.trim() !== ""));
  readonly maxNote = LIMITS.DECISION_NOTE_MAX;

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchAttendanceCorrections({
      [CorrectionQuery.SCOPE]: this.scope,
      [CorrectionQuery.VIEW]: this.view,
      [CorrectionQuery.PAGE]: String(this.page),
      [CorrectionQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
    if (this.scope === CorrectionScope.MINE) void markAttendanceCorrectionsSeen();
  }

  setView(view: CorrectionView) {
    this.view = view;
    this.page = 1;
    return this.load();
  }

  goTo(page: number) {
    this.page = page;
    return this.load();
  }

  setPageSize(size: PageSize) {
    this.pageSize = size;
    this.page = 1;
    return this.load();
  }

  openDetails(item: AttendanceCorrection) {
    this.details = item;
  }

  closeDetails() {
    this.details = null;
  }

  openDecision(item: AttendanceCorrection, action: AttendanceRequestAction) {
    this.decision = { item, action };
    this.note = "";
    this.noteTouched = false;
    this.refusal = null;
  }

  closeDecision() {
    this.decision = null;
  }

  setNote(value: string) {
    this.note = value.slice(0, LIMITS.DECISION_NOTE_MAX);
    this.noteTouched = true;
    this.refusal = null;
  }

  async decide() {
    const decision = this.decision;
    if (!decision) return;
    this.noteTouched = true;
    if (!this.canDecide) return;
    this.saving = true;
    const result = decision.action === AttendanceRequestAction.APPROVE
      ? await approveAttendanceCorrection(decision.item.id, this.note.trim() || null)
      : await rejectAttendanceCorrection(decision.item.id, this.note.trim());
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      toast.success(decision.action === AttendanceRequestAction.APPROVE ? AttendanceRequestText.APPROVED : AttendanceRequestText.REJECTED);
      this.decision = null;
      await this.load();
      return;
    }
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) {
      this.refusal = result.message;
      return;
    }
    if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
  }

  async cancel(item: AttendanceCorrection) {
    this.saving = true;
    const result = await cancelAttendanceCorrection(item.id);
    this.saving = false;
    if (result.status === LoadStatus.OK) {
      toast.success(AttendanceRequestText.CANCELLED);
      await this.load();
      return;
    }
    if (result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT) toast.error(result.message);
    else if (result.status !== LoadStatus.REDIRECTING) toast.error(ToastMessage.FAILED);
  }
}
