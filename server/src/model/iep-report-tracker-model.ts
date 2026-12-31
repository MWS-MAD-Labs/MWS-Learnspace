import type { IepTrackerKind, WaitingAct } from "../constants/iep-narrative";
import type { IepDeliveryState } from "../generated/prisma/client";
import type { ClassReportTrackerCell } from "./class-report-model";

type Named = { id: string; name: string };
export type IepTrackerWeek = { week_number: number; start: string; end: string };

// The same cell as the reports of a class. An IEP report may also be held back from the guardians.
export type IepReportTrackerCell = Omit<ClassReportTrackerCell, "delivery_state"> & { delivery_state: IepDeliveryState | null };

// One student with the one document looked at. `document_id` is the report or the Plan IEP, null before there is one.
export type IepReportTrackerItem = {
  student: { id: string; full_name: string };
  class_name: string | null;
  unit_name: string | null;
  se_teachers: { person_id: string; name: string }[];
  document_id: string | null;
  report: IepReportTrackerCell;
};

export type IepReportTrackerResponse = {
  month: string;
  // The kind shown: the one asked for, or the monthly one where the month does not have it.
  kind: IepTrackerKind;
  kinds: IepTrackerKind[];
  weeks: IepTrackerWeek[];
  // The week shown, of the weekly reports only.
  week: string | null;
  semester: Named | null;
  // The latest month there is something of: this month, or the first one of a semester already prepared.
  last_month: string;
  fill_deadline: string | null;
  items: IepReportTrackerItem[];
};

// A document of the IEP that waits for the person, of any month. `id` is the report, the week or the Plan IEP.
export type WaitingIepReportResponse = {
  id: string;
  student: { id: string; full_name: string };
  kind: IepTrackerKind;
  month: string;
  period_start: string;
  week: IepTrackerWeek | null;
  semester: Named | null;
  act: WaitingAct;
  phase_name: string | null;
  points: number;
  since: string | null;
};
