import { LIMITS } from "#lib/constants/limits.ts";

// A goal is written in points, kept one to a line. Text from before points reads as one point for each of its lines.
export const splitPoints = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

export const joinPoints = (points: readonly string[]): string => points.map((point) => point.trim()).join("\n");

// The first point is the headline of a goal, the rest are listed under it.
export const firstPoint = (text: string): string => splitPoints(text)[0] ?? "";
export const restPoints = (text: string): string[] => splitPoints(text).slice(1);

// What is sent: the points that hold something, trimmed.
export const cleanPoints = (points: readonly string[]): string[] => points.map((point) => point.trim()).filter((point) => point !== "");

// A new form starts with one empty row to write in.
export const emptyPoints = (): string[] => [""];

export const withPointAdded = (points: readonly string[], max: number = LIMITS.IEP_POINTS_MAX): string[] => (points.length >= max ? [...points] : [...points, ""]);

export const withPointChanged = (points: readonly string[], index: number, value: string, pointMax: number = LIMITS.IEP_POINT_MAX): string[] =>
  // A point is one paragraph: a line break typed in becomes a space, so what is sent is always one line.
  points.map((point, at) => (at === index ? value.replace(/\s*[\r\n]+\s*/g, " ").slice(0, pointMax) : point));

// The last row is never taken away, only emptied, so there is always somewhere to write.
export const withPointRemoved = (points: readonly string[], index: number): string[] => {
  const left = points.filter((_, at) => at !== index);
  return left.length === 0 ? [""] : left;
};

export const canAddPoint = (points: readonly string[], max: number = LIMITS.IEP_POINTS_MAX) => points.length < max;
export const canRemovePoint = (points: readonly string[]) => points.length > 1 || (points[0] ?? "") !== "";

// Enter in a row makes the next one instead of saving the form.
export const enterAddsPoint = (key: string, points: readonly string[], max: number = LIMITS.IEP_POINTS_MAX) => key === "Enter" && canAddPoint(points, max);
