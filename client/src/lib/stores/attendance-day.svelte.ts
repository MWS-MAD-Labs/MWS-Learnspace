import { goto } from "$app/navigation";
import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { fetchAttendanceDay, fetchAttendanceHistory, requestAttendanceCorrection, saveAttendance } from "#lib/api/attendance-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { AttendanceQuery } from "#lib/constants/api.ts";
import { AttendanceStatus, SCHOOL_TIME_ZONE, STATUSES_NEEDING_NOTES } from "#lib/constants/attendance.ts";
import { AttendanceText, ToastMessage } from "#lib/constants/copy.ts";
import { classAttendanceRoute } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { attendanceProgress } from "#lib/utils/attendance-progress.ts";
import {
  attendanceDateProblem,
  changedRecords,
  draftRowErrors,
  hasRowErrors,
  isOpenRow,
  mergeDraftAfterReload,
  parseMinutes,
  reasonError,
  sameDraftRow,
  submitSummary,
  summarize,
  toDraft,
  toDraftRow,
  toSaveRecord,
  statusBreakdown,
  withDefaults,
  type Draft,
  type DraftRow,
  type RowErrors,
} from "#lib/utils/attendance.ts";
import { lastSchoolDay, todayIn } from "#lib/utils/school-date.ts";
import { AttendanceDetailsState } from "./attendance-details.svelte.ts";
import { holidays } from "./holidays.svelte.ts";
import { TableViewState } from "./table-view.svelte.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { AttendanceDay, AttendanceRecord, AttendanceSaveRecord } from "#lib/validation/attendance.ts";

export const schoolToday = () => todayIn(SCHOOL_TIME_ZONE);

export const defaultAttendanceDate = () => lastSchoolDay(schoolToday(), holidays.isHoliday);

type Correction = { record: AttendanceRecord; row: DraftRow; reason: string; reasonTouched: boolean };

// State of one class's attendance tab: the day loaded, what the teacher has picked, submitting,
// the details dialog with its history, and the correction dialog.
export class AttendanceDayState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  date = $state("");
  dateError = $state<string | null>(null);
  year = $state<AcademicYear | null>(null);
  day = $state<AttendanceDay | null>(null);
  draft = $state<Draft>({});
  saving = $state(false);
  conflict = $state(false);
  correction = $state<Correction | null>(null);
  details = $state<AttendanceDetailsState | null>(null);
  // The student whose minutes and notes are open in the small dialog.
  noteFor = $state<string | null>(null);
  // Rows the teacher changed. Rows left at the default Present are not counted, so leaving a day asks nothing.
  touched = $state<string[]>([]);
  readonly classId: string;
  readonly view = new TableViewState<AttendanceRecord>({
    rows: () => this.day?.records ?? [],
    searchTexts: (record) => [record.student.full_name, record.student.nick_name, record.student.nis ?? ""],
    sortValue: () => "",
  });
  constructor(classId: string) {
    this.classId = classId;
  }

  readonly changes = $derived.by(() => (this.day ? changedRecords(this.day.records, this.draft) : []));
  readonly dirty = $derived(this.touched.length > 0);
  readonly canSubmit = $derived(this.changes.length > 0);
  // Only rows still open and given a status can be wrong.
  readonly errors = $derived.by(() => {
    const errors: Record<string, RowErrors> = {};
    for (const record of this.day?.records ?? []) {
      const row = this.draft[record.student.id];
      if (isOpenRow(record) && row?.status) errors[record.student.id] = draftRowErrors(row);
    }
    return errors;
  });
  readonly hasErrors = $derived(Object.values(this.errors).some(hasRowErrors));
  readonly summary = $derived.by(() => summarize((this.day?.records ?? []).map((record) => this.draft[record.student.id]?.status ?? null)));
  readonly hasUnmarked = $derived(
    (this.day?.records ?? []).some((record) => isOpenRow(record) && this.draft[record.student.id]?.status === null),
  );
  readonly hasOpenRows = $derived((this.day?.records ?? []).some(isOpenRow));
  readonly allSubmitted = $derived((this.day?.records.length ?? 0) > 0 && (this.day?.records ?? []).every((record) => record.submitted));
  readonly totalCount = $derived(this.day?.records.length ?? 0);
  readonly submittedCount = $derived((this.day?.records ?? []).filter((record) => record.submitted).length);
  readonly unsubmittedCount = $derived(this.totalCount - this.submittedCount);
  readonly editableUnsubmittedCount = $derived((this.day?.records ?? []).filter(isOpenRow).length);
  readonly draftReadyCount = $derived(this.changes.length);
  readonly progress = $derived(
    attendanceProgress({
      total: this.totalCount,
      submitted: this.submittedCount,
      editable: this.editableUnsubmittedCount,
      ready: this.draftReadyCount,
    }),
  );

  readonly correctionErrors = $derived<RowErrors>(this.correction ? draftRowErrors(this.correction.row) : {});
  readonly correctionReasonError = $derived(this.correction?.reasonTouched ? reasonError(this.correction.reason) : null);
  readonly canSaveCorrection = $derived(
    this.correction !== null &&
      this.correction.row.status !== null &&
      !sameDraftRow(this.correction.row, toDraftRow(this.correction.record)) &&
      !hasRowErrors(this.correctionErrors) &&
      reasonError(this.correction.reason) === null,
  );

  // The active year is fetched once and decides how far back the calendar goes.
  async #ensureYear(): Promise<LoadStatus> {
    if (this.year) return LoadStatus.OK;
    const years = await fetchAcademicYears();
    if (years.status !== LoadStatus.OK) return years.status;
    this.year = years.data.find((year) => year.is_active) ?? null;
    return LoadStatus.OK;
  }

  // keepDraft reloads the server data but keeps what the teacher picked on rows still open.
  async load(date: string, { keepDraft = false } = {}) {
    const previous = keepDraft ? this.draft : null;
    this.date = date;
    this.conflict = false;
    this.dateError = null;
    this.status = LoadStatus.LOADING;

    const yearStatus = await this.#ensureYear();
    if (yearStatus !== LoadStatus.OK) {
      this.status = yearStatus;
      return;
    }
    if (!this.year) {
      this.dateError = AttendanceText.NO_ACTIVE_YEAR;
      this.status = LoadStatus.INVALID;
      return;
    }
    this.dateError = attendanceDateProblem(date, { today: schoolToday(), yearStart: this.year.start_date, holidayName: holidays.nameOn });
    if (this.dateError) {
      this.status = LoadStatus.INVALID;
      return;
    }

    const result = await fetchAttendanceDay(this.classId, date);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.day = result.data;
    this.draft = withDefaults(result.data.records, previous ? mergeDraftAfterReload(result.data.records, previous) : toDraft(result.data.records));
    if (!previous) {
      this.touched = [];
      this.view.goTo(1);
    }
    this.status = LoadStatus.OK;
  }

  reload() {
    return this.load(this.date);
  }

  // The Reload button after a conflict: fresh server data, picks kept.
  async reloadKeepingDraft() {
    await this.load(this.date, { keepDraft: true });
    if (this.status === LoadStatus.OK) toast.info(AttendanceText.RELOADED_KEPT);
  }

  // Asks before throwing away unsaved changes, then moves the URL to the new day.
  async requestDate(date: string) {
    if (date === this.date) return;
    if (this.dirty) {
      const discard = await confirm.ask({
        title: AttendanceText.DISCARD_TITLE,
        message: AttendanceText.DISCARD_MESSAGE,
        confirmLabel: AttendanceText.DISCARD_CONFIRM,
      });
      if (!discard) return;
    }
    await goto(`${classAttendanceRoute(this.classId)}?${new URLSearchParams({ [AttendanceQuery.DATE]: date })}`);
  }

  #touch(studentId: string) {
    if (!this.touched.includes(studentId)) this.touched = [...this.touched, studentId];
  }

  // Late, Sick and Excused need a note, so the small dialog opens for them straight away.
  setStatus(studentId: string, status: AttendanceStatus) {
    const row = this.draft[studentId];
    if (!row || row.status === status) return;
    this.draft[studentId] = { ...row, status, minutes_late: status === AttendanceStatus.LATE ? row.minutes_late : null };
    this.#touch(studentId);
    if (STATUSES_NEEDING_NOTES.includes(status)) this.noteFor = studentId;
  }

  setMinutes(studentId: string, value: string) {
    const row = this.draft[studentId];
    if (!row) return;
    this.draft[studentId] = { ...row, minutes_late: parseMinutes(value) };
    this.#touch(studentId);
  }

  setNotes(studentId: string, value: string) {
    const row = this.draft[studentId];
    if (!row) return;
    this.draft[studentId] = { ...row, notes: value };
    this.#touch(studentId);
  }

  openNote(studentId: string) {
    this.noteFor = studentId;
  }

  closeNote() {
    this.noteFor = null;
  }

  // A submitted record also loads its history. Each dialog has its own state, so a late answer
  // only ever fills the dialog it was asked for.
  async openDetails(record: AttendanceRecord) {
    const details = new AttendanceDetailsState(record);
    this.details = details;
    if (!record.submitted) return;
    const result = await fetchAttendanceHistory(this.classId, this.date, record.student.id);
    details.finishHistory(result.status, result.status === LoadStatus.OK ? result.data : []);
  }

  closeDetails() {
    this.details = null;
  }

  // One place for every save: shows what went wrong and reloads the day when it worked.
  async #persist(records: AttendanceSaveRecord[], reason?: string): Promise<LoadStatus> {
    if (!this.day) return LoadStatus.UNAVAILABLE;
    this.saving = true;
    const result = await saveAttendance(this.classId, {
      date: this.date,
      expected_version: this.day.version,
      records,
      ...(reason ? { reason } : {}),
    });
    this.saving = false;

    switch (result.status) {
      case LoadStatus.OK:
        await this.load(this.date, { keepDraft: true });
        return LoadStatus.OK;
      case LoadStatus.CONFLICT:
        // The draft stays, so the teacher can compare after reloading.
        this.conflict = true;
        toast.error(AttendanceText.CONFLICT);
        return LoadStatus.CONFLICT;
      case LoadStatus.INVALID:
        toast.error(result.message);
        return LoadStatus.INVALID;
      case LoadStatus.FORBIDDEN:
        await this.load(this.date, { keepDraft: true });
        return LoadStatus.FORBIDDEN;
      case LoadStatus.REDIRECTING:
        return LoadStatus.REDIRECTING;
      default:
        toast.error(ToastMessage.FAILED);
        return LoadStatus.UNAVAILABLE;
    }
  }

  // Submitting locks the rows, so it asks first.
  async submit() {
    if (!this.day || !this.canSubmit || this.hasErrors || this.saving) return;
    const records = this.changes;
    const confirmed = await confirm.ask({
      title: AttendanceText.SUBMIT_TITLE,
      message: submitSummary(records.length, statusBreakdown(records.map((record) => record.status))),
      confirmLabel: AttendanceText.SUBMIT_CONFIRM,
    });
    if (confirmed && (await this.#persist(records)) === LoadStatus.OK) {
      this.touched = [];
      toast.success(AttendanceText.SUBMITTED);
    }
  }

  // row starts the form from an older version, for Restore This Version.
  openCorrection(record: AttendanceRecord, row: DraftRow = toDraftRow(record)) {
    this.correction = { record, row, reason: "", reasonTouched: false };
  }

  // Restoring is a correction like any other: it needs a reason and adds an entry to the history.
  restore(record: AttendanceRecord, row: DraftRow) {
    this.closeDetails();
    this.openCorrection(record, row);
  }

  closeCorrection() {
    this.correction = null;
  }

  setCorrectionStatus(status: AttendanceStatus) {
    const { correction } = this;
    if (correction) {
      correction.row = { ...correction.row, status, minutes_late: status === AttendanceStatus.LATE ? correction.row.minutes_late : null };
    }
  }

  setCorrectionMinutes(value: string) {
    if (this.correction) this.correction.row = { ...this.correction.row, minutes_late: parseMinutes(value) };
  }

  setCorrectionNotes(value: string) {
    if (this.correction) this.correction.row = { ...this.correction.row, notes: value };
  }

  setCorrectionReason(value: string) {
    if (this.correction) {
      this.correction.reason = value;
      this.correction.reasonTouched = true;
    }
  }

  async saveCorrection() {
    const { correction } = this;
    if (!correction || !correction.row.status || !this.canSaveCorrection || this.saving) return;
    this.saving = true;
    const record = toSaveRecord(correction.record.student.id, { ...correction.row, status: correction.row.status });
    const result = await requestAttendanceCorrection(this.classId, { date: this.date, ...record, reason: correction.reason.trim() });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        await this.load(this.date);
        toast.success(AttendanceText.CORRECTION_REQUESTED);
        this.correction = null;
        return;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        return;
      case LoadStatus.FORBIDDEN:
        await this.load(this.date);
        return;
      case LoadStatus.REDIRECTING:
        return;
      default:
        toast.error(ToastMessage.FAILED);
    }
  }
}
