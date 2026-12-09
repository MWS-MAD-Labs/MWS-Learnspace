import type { IepOverviewReason } from "../constants/iep";
import type { IepReportStatus, IepReportType } from "../generated/prisma/client";

export type IepOverviewResponse = {
  period: { start: string; end: string };
  students: number;
  goals: { active: number; achieved: number };
  weeks: { submitted: number; expected: number };
  reports: { report_type: IepReportType; status: IepReportStatus; count: number }[];
  trend: { week_starting: string; average_score: number; scored: number }[];
  distribution: { score: number; count: number }[];
  attention: { student: { id: string; full_name: string }; reasons: IepOverviewReason[] }[];
};
