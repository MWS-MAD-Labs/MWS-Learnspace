import { fetchLevelTexts, fetchMidStudent, fetchStudentReport, fillClassReport, fillMidReport } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { type PeriodKind, ReportFillSkip, ReportTextKind } from "#lib/constants/class-report.ts";
import { ReportFillText, ToastMessage } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { batches, planMonthly, planPeriod, type FillPlan } from "#lib/utils/class-report-fill.ts";
import type { ReportFillResult } from "#lib/validation/class-report.ts";
import { toast } from "./toast.svelte.ts";

export type FillSource = { kind: "MONTHLY"; month: string } | { kind: PeriodKind; semesterId: string };

// Putting the texts of Narrative Texts into the students of a class: the students are read and a plan is made of what would be written, shown to the person,
// and only then sent. The server fills again only what is still empty, so the plan is not trusted blindly.
export class ClassReportFillState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  open = $state(false);
  plan = $state<FillPlan | null>(null);
  sending = $state(false);

  constructor(
    private readonly classId: string,
    private readonly source: FillSource,
    private readonly studentIds: () => string[],
    private readonly onfilled: () => void,
  ) {}

  get count(): number {
    return this.plan?.entries.length ?? 0;
  }

  // Filling asks for something to fill, and is not asked twice at once.
  get canFill(): boolean {
    return this.status === LoadStatus.OK && this.count > 0 && !this.sending;
  }

  async show() {
    this.open = true;
    this.plan = null;
    this.status = LoadStatus.LOADING;
    const kind = this.source.kind === "MONTHLY" ? ReportTextKind.MONTHLY : ReportTextKind[this.source.kind];
    const texts = await fetchLevelTexts(kind);
    if (texts.status !== LoadStatus.OK) return void (this.status = texts.status);
    const source = this.source;
    const ids = this.studentIds();
    const read: unknown[] = [];
    let next = 0;
    let failed = false;
    // A few students are read together: one after the other is slow for a class, all at once would hit the limit of reads.
    const worker = async () => {
      while (next < ids.length && !failed) {
        const id = ids[next++]!;
        const result = source.kind === "MONTHLY" ? await fetchStudentReport(this.classId, source.month, id) : await fetchMidStudent(this.classId, source.semesterId, id, source.kind);
        if (result.status === LoadStatus.OK) read.push(result.data);
        else failed = true;
      }
    };
    await Promise.all(Array.from({ length: Math.min(LIMITS.REPORT_FILL_READ_PARALLEL, ids.length) }, worker));
    if (failed) return void (this.status = LoadStatus.UNAVAILABLE);
    this.plan = source.kind === "MONTHLY" ? planMonthly(texts.data, read as Parameters<typeof planMonthly>[1]) : planPeriod(texts.data, read as Parameters<typeof planPeriod>[1]);
    this.status = LoadStatus.OK;
  }

  close() {
    if (!this.sending) this.open = false;
  }

  async fill() {
    if (!this.canFill || !this.plan) return;
    this.sending = true;
    const source = this.source;
    let filled = 0;
    let left = 0;
    for (const entries of batches(this.plan.entries, LIMITS.REPORT_FILL_BATCH)) {
      const result = await (source.kind === "MONTHLY" ? fillClassReport(this.classId, source.month, entries) : fillMidReport(this.classId, source.semesterId, entries, source.kind));
      if (result.status !== LoadStatus.OK) {
        this.sending = false;
        toast.error(result.status === LoadStatus.INVALID || result.status === LoadStatus.CONFLICT ? result.message : ToastMessage.FAILED);
        if (filled > 0) this.onfilled();
        return;
      }
      filled += result.data.filled;
      left += leftOut(result.data);
    }
    this.sending = false;
    this.open = false;
    toast.success(`${filled} ${ReportFillText.DONE}${left > 0 ? ` ${ReportFillText.PARTIAL}` : ""}`);
    this.onfilled();
  }
}

// What the server left out for a reason other than a part that was written meanwhile.
const leftOut = (result: ReportFillResult) => result.skipped.filter((row) => row.reason !== ReportFillSkip.ALREADY_WRITTEN).reduce((sum, row) => sum + row.count, 0);
