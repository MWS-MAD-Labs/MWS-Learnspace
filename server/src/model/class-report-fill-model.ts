import type { ReportFillSkip } from "../constants/class-report-fill";

export type ReportFillResponse = { filled: number; skipped: { reason: ReportFillSkip; count: number }[] };
