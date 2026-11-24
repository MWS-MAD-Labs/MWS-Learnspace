import { IepRunningText } from "#lib/constants/copy.ts";
import { REPORT_STATUS_LABEL } from "./iep-report.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";

// The one word a month of the card says about its report: none yet, in progress, or where it stands in review.
export function monthStateWord(item: IepReportItem | null): string {
  if (!item) return "";
  return item.in_progress ? IepRunningText.IN_PROGRESS : REPORT_STATUS_LABEL[item.status];
}
