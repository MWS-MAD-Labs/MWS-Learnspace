import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { fetchStudentReports, generateSummary } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { IepReportText, ToastMessage } from "#lib/constants/copy.ts";
import { summaryOptions, type SummaryOption } from "#lib/utils/iep-report.ts";
import type { IepReport } from "#lib/validation/iep-report.ts";
import { toast } from "./toast.svelte.ts";

// The mid semester and semester summaries a student can have made, and the one chosen to build.
export class IepSummaryState {
  options = $state<SummaryOption[]>([]);
  chosen = $state("");
  saving = $state(false);
  readonly option = $derived(this.options.find((item) => item.value === this.chosen) ?? null);

  constructor(
    readonly studentId: string,
    private readonly today: () => string,
  ) {}

  async load() {
    const [years, reports] = await Promise.all([fetchAcademicYears(), fetchStudentReports(this.studentId, { [IepReportQuery.SIZE]: "100" })]);
    const year = years.status === LoadStatus.OK ? (years.data.find((item) => item.is_active) ?? null) : null;
    this.options = reports.status === LoadStatus.OK ? summaryOptions(year, this.today(), reports.data.items) : [];
    if (!this.options.some((item) => item.value === this.chosen)) this.chosen = this.options[0]?.value ?? "";
  }

  choose(value: string) {
    this.chosen = value;
  }

  // Returns the report when it was built, so the page can open it.
  async generate(): Promise<IepReport | null> {
    const option = this.option;
    if (!option || this.saving) return null;
    this.saving = true;
    const result = await generateSummary(this.studentId, { report_type: option.type, semester_start: option.start, expected_version: option.report?.version ?? 0 });
    this.saving = false;
    switch (result.status) {
      case LoadStatus.OK:
        toast.success(option.report ? IepReportText.GENERATED_AGAIN : IepReportText.GENERATED);
        await this.load();
        return result.data;
      case LoadStatus.INVALID:
      case LoadStatus.CONFLICT:
        toast.error(result.message);
        await this.load();
        return null;
      case LoadStatus.REDIRECTING:
        return null;
      default:
        toast.error(ToastMessage.FAILED);
        return null;
    }
  }
}
