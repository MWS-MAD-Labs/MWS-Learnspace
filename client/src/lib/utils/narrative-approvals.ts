import { NARRATIVE_KIND_LABEL, NarrativeApprovalText, NarrativeKind } from "#lib/constants/class-narrative.ts";
import { classNarrativeRoute } from "#lib/constants/routes.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import type { WaitingNarrative } from "#lib/validation/class-narrative.ts";

export const approvalKey = (item: { class: { id: string }; kind: string; key: string }) => `${item.class.id}:${item.kind}:${item.key}`;

// Which report a narrative is for: the month of a monthly one, else the kind and the semester.
export const approvalPeriod = (item: WaitingNarrative) =>
  item.kind === NarrativeKind.MONTHLY ? `${NARRATIVE_KIND_LABEL[item.kind]} · ${monthLabel(item.key)}` : `${NARRATIVE_KIND_LABEL[item.kind]} · ${item.semester_name ?? ""}`;

// The phase it waits in, when the unit has more than one.
export const approvalPhase = (item: WaitingNarrative) => (item.phases > 1 ? `${NarrativeApprovalText.PHASE} ${item.phase + 1} ${NarrativeApprovalText.OF} ${item.phases}` : NarrativeApprovalText.EDITOR);

// The narrative in the tab of its report, to read before approving.
export const approvalHref = (item: WaitingNarrative) =>
  classNarrativeRoute(item.class.id, { kind: item.kind, ...(item.kind === NarrativeKind.MONTHLY ? { month: item.key } : { semester: item.key }) });

export const approveMessage = (count: number) => `${count} ${count === 1 ? NarrativeApprovalText.CONFIRM_ONE : NarrativeApprovalText.CONFIRM_MANY}`;

export const APPROVAL_COLUMNS = [
  { key: "pick", label: NarrativeApprovalText.SELECT },
  { key: "class", label: NarrativeApprovalText.CLASS },
  { key: "report", label: NarrativeApprovalText.REPORT },
  { key: "phase", label: NarrativeApprovalText.PHASE_COLUMN },
  { key: "since", label: NarrativeApprovalText.SINCE },
  { key: "result", label: NarrativeApprovalText.RESULT },
];
