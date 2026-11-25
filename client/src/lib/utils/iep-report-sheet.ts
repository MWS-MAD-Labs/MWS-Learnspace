import { IepPrintText } from "#lib/constants/copy.ts";
import { REPORT_TYPE_LABEL, preparedLine, reportPeriodLabel } from "./iep-report.ts";
import type { IepReport } from "#lib/validation/iep-report.ts";

// What the card beside the sheet says about the report: one label and one value each.
export const reportFacts = (report: IepReport): { label: IepPrintText; value: string }[] => [
  { label: IepPrintText.SHEET_TYPE, value: REPORT_TYPE_LABEL[report.report_type] },
  { label: IepPrintText.SHEET_PERIOD, value: reportPeriodLabel(report.period_start, report.period_end) },
  { label: IepPrintText.SHEET_VERSION, value: String(report.current.version_number) },
  { label: IepPrintText.SHEET_PREPARED, value: preparedLine(report.current.generated_by.name, report.current.generated_at, report.current.version_number).replace(`${IepPrintText.SHEET_PREPARED} `, "") },
];
