import type { LevelTone } from "#lib/constants/ui.ts";

export type LevelStudent = { label: string; hint?: string };
export type DistributionLevel = { key: string; label: string; tone: LevelTone; students: readonly LevelStudent[] };
export type LevelSegment = DistributionLevel & { count: number; share: number; text: string };

// Each level with its count and its share of the bar. A level nobody is in keeps its count but draws no segment.
export function levelSegments(levels: readonly DistributionLevel[]): LevelSegment[] {
  const total = levels.reduce((sum, level) => sum + level.students.length, 0);
  return levels.map((level) => {
    const count = level.students.length;
    return { ...level, count, share: total === 0 ? 0 : (count / total) * 100, text: `${count} ${level.label}` };
  });
}

// What the bar says to a screen reader, as the counts read in order.
export function distributionLabel(segments: readonly LevelSegment[]): string {
  return segments.map((segment) => segment.text).join(", ");
}
