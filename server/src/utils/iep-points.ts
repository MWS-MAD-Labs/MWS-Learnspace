// A goal is written in points. They are stored one to a line, so text from before points were asked for reads as one point
// for each of its lines.
export const splitPoints = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

export const joinPoints = (points: readonly string[]): string => points.map((point) => point.trim()).join("\n");

// One point as it is compared: no capitals, no extra spaces.
const pointKey = (point: string) => point.trim().replace(/\s+/g, " ").toLocaleLowerCase();

// The points of a goal as one key. The order of the points does not matter.
export const pointsKey = (points: readonly string[]): string => points.map(pointKey).sort().join("\n");
