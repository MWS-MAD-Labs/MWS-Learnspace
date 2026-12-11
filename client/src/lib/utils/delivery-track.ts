import { IepDeliveryText } from "#lib/constants/copy.ts";
import { BadgeTone, StepState } from "#lib/constants/ui.ts";
import type { Step } from "#lib/components/ui/StepList.svelte";

// One stop on the way of a report to the guardians: what it is, one word of where it stands, and the line that says more. The stops of the
// reports of the IEP and of the monthly report of a class are the same.
export type TrackStep = { key: string; title: string; status: string; tone: BadgeTone; details: string[] };

// The guardians of a publication with what became of the notice to each, which is all the stop of the email needs.
export type NoticedGuardians = { notice: { state: string; error: string | null } | null }[];

const SENT = "SENT";
const FAILED = "FAILED";

// What became of the email to the guardians of a publication, in one word and one line.
export function emailStep(guardians: NoticedGuardians, sent: boolean): Pick<TrackStep, "status" | "tone" | "details"> {
  if (!sent) return { status: IepDeliveryText.TRACK_NOT_YET, tone: BadgeTone.NEUTRAL, details: [IepDeliveryText.TRACK_AFTER_SENT] };
  const notices = guardians.map((guardian) => guardian.notice);
  if (guardians.length === 0 || notices.some((notice) => notice === null)) return { status: IepDeliveryText.EMAIL_NONE, tone: BadgeTone.NEUTRAL, details: [] };
  const count = (state: string) => notices.filter((notice) => notice?.state === state).length;
  const total = guardians.length;
  const failed = count(FAILED);
  const delivered = count(SENT);
  const reason = guardians.find((guardian) => guardian.notice?.state === FAILED)?.notice?.error ?? "";
  if (failed === total) return { status: IepDeliveryText.EMAIL_FAILED, tone: BadgeTone.DANGER, details: reason ? [reason] : [] };
  if (failed > 0) return { status: IepDeliveryText.TRACK_PARTLY, tone: BadgeTone.WARNING, details: [`${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}`, ...(reason ? [reason] : [])] };
  if (delivered === total) return { status: IepDeliveryText.TRACK_SUCCESS, tone: BadgeTone.SUCCESS, details: [`${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}`] };
  if (delivered > 0) return { status: IepDeliveryText.TRACK_PARTLY, tone: BadgeTone.WARNING, details: [`${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}`, IepDeliveryText.TRACK_PORTAL_CLOSED] };
  return { status: IepDeliveryText.TRACK_WAITING, tone: BadgeTone.INFO, details: [IepDeliveryText.EMAIL_SKIPPED] };
}

const STEP_OF: Partial<Record<BadgeTone, StepState>> = { [BadgeTone.SUCCESS]: StepState.DONE, [BadgeTone.ACCENT]: StepState.DONE, [BadgeTone.DANGER]: StepState.DANGER, [BadgeTone.WARNING]: StepState.WARNING };

// The stops as a short list of steps: done, the first one not done is now, and those after are ahead; a stop that went wrong keeps its colour.
// The word of each stop and its lines become the line under it. `resend` sits on the stop of the email.
export function trackSteps(steps: readonly TrackStep[], resend?: Step["action"]): Step[] {
  const now = steps.findIndex((step) => STEP_OF[step.tone] !== StepState.DONE);
  return steps.map((step, index) => ({
    key: step.key,
    label: step.title,
    meta: [step.status, ...step.details].filter(Boolean).join(" · "),
    state: STEP_OF[step.tone] ?? (index === now ? StepState.CURRENT : StepState.OPEN),
    ...(step.key === "email" && resend ? { action: resend } : {}),
  }));
}
