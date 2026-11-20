import { MtssProgressMode, MtssSignal } from "#lib/constants/mtss.ts";
import type { MtssCheckIn, MtssIntervention } from "#lib/validation/mtss.ts";
import { SIGNAL_LABEL } from "./mtss-intervention.ts";
import { daysBetween } from "./school-date.ts";

const LEVELS: readonly MtssSignal[] = [MtssSignal.EMERGING, MtssSignal.DEVELOPING, MtssSignal.CONSISTENT];

export type ChartPoint = { date: string; x: number; y: number };
export type ChartTick = { y: number; label: string };

// What the progress chart draws, in fractions from 0 to 1 so the component only scales them: the check-ins that happened across
// the weeks of the intervention, the baseline at its start and the target as a line.
export type ChartData = {
  points: ChartPoint[];
  baseline: { x: number; y: number } | null;
  target: number | null;
  ticks: ChartTick[];
};

const performed = (checkIns: readonly MtssCheckIn[]) => checkIns.filter((checkIn) => checkIn.performed).sort((left, right) => left.date.localeCompare(right.date));

export const hasProgress = (checkIns: readonly MtssCheckIn[]) => performed(checkIns).some((checkIn) => checkIn.value !== null || checkIn.signal !== null);

export function chartData(intervention: MtssIntervention, checkIns: readonly MtssCheckIn[]): ChartData {
  const span = Math.max(daysBetween(intervention.started_on, intervention.review_on), 1);
  const lastDay = performed(checkIns).at(-1)?.date ?? intervention.review_on;
  const length = Math.max(span, daysBetween(intervention.started_on, lastDay), 1);
  const x = (date: string) => Math.min(Math.max(daysBetween(intervention.started_on, date) / length, 0), 1);

  if (intervention.goal.mode === MtssProgressMode.QUALITATIVE) {
    const y = (signal: MtssSignal) => LEVELS.indexOf(signal) / (LEVELS.length - 1);
    return {
      points: performed(checkIns).flatMap((checkIn) => (checkIn.signal ? [{ date: checkIn.date, x: x(checkIn.date), y: y(checkIn.signal) }] : [])),
      baseline: intervention.baseline.signal ? { x: 0, y: y(intervention.baseline.signal) } : null,
      target: null,
      ticks: LEVELS.map((signal) => ({ y: y(signal), label: SIGNAL_LABEL[signal] })),
    };
  }

  const values = [...performed(checkIns).flatMap((checkIn) => (checkIn.value === null ? [] : [checkIn.value])), ...(intervention.baseline.value === null ? [] : [intervention.baseline.value]), ...(intervention.target_value === null ? [] : [intervention.target_value])];
  const min = values.length === 0 ? 0 : Math.min(...values);
  const max = values.length === 0 ? 1 : Math.max(...values);
  const pad = (max - min || Math.abs(max) || 1) * 0.1;
  const lo = min - pad;
  const hi = max + pad;
  const y = (value: number) => (value - lo) / (hi - lo);
  return {
    points: performed(checkIns).flatMap((checkIn) => (checkIn.value === null ? [] : [{ date: checkIn.date, x: x(checkIn.date), y: y(checkIn.value) }])),
    baseline: intervention.baseline.value === null ? null : { x: 0, y: y(intervention.baseline.value) },
    target: intervention.target_value === null ? null : y(intervention.target_value),
    // One tick when everything sits at one value, so no two ticks carry the same label.
    ticks: [...new Set(min === max ? [min] : [min, (min + max) / 2, max])].map((value) => ({ y: y(value), label: String(Math.round(value * 10) / 10) })),
  };
}

// What a screen reader hears for the chart: the way from the baseline to the latest, and the target.
export function chartSummary(intervention: MtssIntervention): string {
  const { baseline, latest, target, unit } = intervention.progress;
  const say = (value: number | MtssSignal | null) => (value === null ? "" : typeof value === "number" ? `${value}${unit ? ` ${unit}` : ""}` : SIGNAL_LABEL[value]);
  return [baseline !== null ? `Baseline ${say(baseline)}` : "", latest !== null ? `latest ${say(latest)}` : "", target !== null ? `target ${say(target)}` : ""].filter((part) => part !== "").join(", ");
}
