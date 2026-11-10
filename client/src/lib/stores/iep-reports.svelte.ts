import { fetchStudentReports } from "#lib/api/iep-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepReportQuery } from "#lib/constants/api.ts";
import { ALL_REPORT_STATUSES, ALL_REPORT_TYPES, type IepReportStatus, type IepReportType } from "#lib/constants/iep.ts";
import { DEFAULT_PAGE_SIZE, type PageSize } from "#lib/constants/ui.ts";
import { auditSlice } from "#lib/utils/audit.ts";
import type { IepReportList } from "#lib/validation/iep-report.ts";

type TypeFilter = IepReportType | typeof ALL_REPORT_TYPES;
type StatusFilter = IepReportStatus | typeof ALL_REPORT_STATUSES;

// State of /iep/students/[id]/reports: every report of a student, filtered by type and status and paged by the server.
export class IepReportsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepReportList | null>(null);
  page = $state(1);
  pageSize = $state<PageSize>(DEFAULT_PAGE_SIZE);
  type = $state<TypeFilter>(ALL_REPORT_TYPES);
  reportStatus = $state<StatusFilter>(ALL_REPORT_STATUSES);
  #request = 0;

  readonly slice = $derived(this.data ? auditSlice(this.data.paging, this.data.items.length) : null);

  constructor(
    readonly studentId: string,
    initialType: TypeFilter = ALL_REPORT_TYPES,
  ) {
    this.type = initialType;
  }

  async load() {
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchStudentReports(this.studentId, {
      [IepReportQuery.REPORT_TYPE]: this.type === ALL_REPORT_TYPES ? "" : this.type,
      [IepReportQuery.STATUS]: this.reportStatus === ALL_REPORT_STATUSES ? "" : this.reportStatus,
      [IepReportQuery.PAGE]: String(this.page),
      [IepReportQuery.SIZE]: this.pageSize,
    });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.data = result.data;
    this.status = LoadStatus.OK;
  }

  setType(type: TypeFilter) {
    this.type = type;
    this.page = 1;
    return this.load();
  }

  setReportStatus(status: StatusFilter) {
    this.reportStatus = status;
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
}
