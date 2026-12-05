import { IepWeekSendText } from "#lib/constants/copy.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { IepWeekSendRow } from "#lib/validation/iep.ts";

export const sendStatus = (row: Pick<IepWeekSendRow, "ready" | "submitted">): { label: IepWeekSendText; tone: BadgeTone } =>
  row.submitted ? { label: IepWeekSendText.SUBMITTED, tone: BadgeTone.SUCCESS } : row.ready ? { label: IepWeekSendText.READY, tone: BadgeTone.PRIMARY } : { label: IepWeekSendText.NOT_READY, tone: BadgeTone.NEUTRAL };

// The week can be sent when at least one student is ready.
export const canSendWeek = (rows: readonly Pick<IepWeekSendRow, "ready">[], sending: boolean) => !sending && rows.some((row) => row.ready);

export const countOf = (done: number, total: number) => `${done}/${total}`;
