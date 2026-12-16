import { NARRATIVE_STATUS_LABEL, NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { waitingFor } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";
import { REPORT_VIEW_LABEL, ReportView } from "#lib/constants/class-report.ts";
import { withReportView } from "#lib/constants/routes.ts";

export const REPORT_VIEW_OPTIONS = Object.values(ReportView).map((value) => ({ value, label: REPORT_VIEW_LABEL[value] }));

// The look a report tab opens in: the one the address asks for, else the narrative while it is not approved, and the report once it is.
export function reportViewOf(asked: string | null, status: NarrativeStatus | null | undefined): ReportView {
  if (asked === ReportView.NARRATIVE || asked === ReportView.REPORT) return asked;
  return status === NarrativeStatus.APPROVED ? ReportView.REPORT : ReportView.NARRATIVE;
}

// What the row above a report tab says of the narrative in its Narrative look: where it stands, and who it waits for.
export const narrativeStanding = (narrative: ClassNarrative | null | undefined) =>
  narrative ? { label: NARRATIVE_STATUS_LABEL[narrative.status ?? NarrativeStatus.DRAFT], waiting: waitingFor(narrative.review) } : null;

// Another period of the tab keeps the look only when it was asked for; otherwise the new period opens in its own.
export const keepView = (href: string, asked: string | null, view: ReportView) => (asked ? withReportView(href, view) : href);
