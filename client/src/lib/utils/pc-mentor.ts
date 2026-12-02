import { PeriodKind } from "#lib/constants/class-report.ts";
import { PcMentorText } from "#lib/constants/copy.ts";
import type { PcReportItem } from "#lib/validation/pc-mentor.ts";
import { monthLabel } from "./class-report.ts";

// A report as one value of the address and of a select: its kind and its key (the month, or the semester).
export const reportValue = (report: Pick<PcReportItem, "kind" | "key">) => `${report.kind}:${report.key}`;

export function parseReportValue(value: string | null): { kind: PcReportItem["kind"]; key: string } | null {
  if (!value) return null;
  const at = value.indexOf(":");
  const kind = value.slice(0, at);
  const key = value.slice(at + 1);
  if (kind === "MONTHLY" || kind === PeriodKind.MID_SEMESTER || kind === PeriodKind.SEMESTER) return key === "" ? null : { kind, key };
  return null;
}

export const reportOptionLabel = (report: PcReportItem) => (report.kind === "MONTHLY" ? `${PcMentorText.MONTHLY} ${monthLabel(report.key)}` : (report.label ?? report.key));
