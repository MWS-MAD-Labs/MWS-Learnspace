import { LIMITS } from "../constants/limits";
import { joinPoints, splitPoints } from "./iep-points";

type Short = { statement: string; strategies: readonly { title: string; description: string }[] };

const oneLine = (text: string) => text.trim().replace(/\s+/g, " ");

// The words of a goal of the weeks as its short term goal has them, for the columns of a goal version. A goal has at most IEP_POINTS_MAX
// points, so a statement of more lines is kept as one. The strategies lose their descriptions when they do not fit together.
export function wordsOfShortGoal(short: Short): { goal_text: string; strategy_support: string } {
  const lines = splitPoints(short.statement);
  const goal = lines.length > LIMITS.IEP_POINTS_MAX ? oneLine(short.statement) : joinPoints(lines);
  const full = joinPoints(short.strategies.map((strategy) => oneLine(`${strategy.title}: ${strategy.description}`)));
  const strategy = full.length <= LIMITS.IEP_TEXT_MAX ? full : joinPoints(short.strategies.map((item) => oneLine(item.title)));
  // A statement from before the limit of a short term goal may be longer than a goal holds.
  return { goal_text: goal.slice(0, LIMITS.IEP_TEXT_MAX), strategy_support: strategy };
}
