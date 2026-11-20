import { StrategyCatalogText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { MtssTier } from "#lib/constants/mtss.ts";
import type { MtssStrategyCatalog, StrategyBody } from "#lib/validation/mtss.ts";
import { cleanPoints, emptyPoints } from "./points.ts";

// A strategy as it is edited. The minutes are typed, the lists hold a row to write in, and the tags are the rows of a list too.
export type StrategyForm = {
  name: string;
  overview: string;
  how_it_works: string;
  tiers: MtssTier[];
  focus_area_ids: string[];
  best_for: string[];
  steps: string[];
  materials: string[];
  duration: string;
  group_friendly: boolean;
  tags: string[];
};

export const emptyStrategyForm = (): StrategyForm => ({
  name: "",
  overview: "",
  how_it_works: "",
  tiers: [],
  focus_area_ids: [],
  best_for: emptyPoints(),
  steps: emptyPoints(),
  materials: emptyPoints(),
  duration: "",
  group_friendly: false,
  tags: emptyPoints(),
});

const rows = (points: readonly string[]) => (points.length === 0 ? emptyPoints() : [...points]);

export const strategyFormFrom = (strategy: MtssStrategyCatalog): StrategyForm => ({
  name: strategy.name,
  overview: strategy.overview,
  how_it_works: strategy.how_it_works,
  tiers: [...strategy.tiers],
  focus_area_ids: strategy.focus_areas.map((area) => area.id),
  best_for: rows(strategy.best_for),
  steps: rows(strategy.steps),
  materials: rows(strategy.materials),
  duration: strategy.duration_minutes === null ? "" : String(strategy.duration_minutes),
  group_friendly: strategy.group_friendly,
  tags: rows(strategy.tags),
});

// The tags as they are stored: trimmed, in lower case, and none empty.
const tagsOf = (tags: readonly string[]) => cleanPoints(tags).map((tag) => tag.toLowerCase());

// The minutes: nothing, or a whole number inside what the server takes.
export function minutesOf(text: string): number | null | undefined {
  const value = text.trim();
  if (value === "") return null;
  if (!/^\d{1,3}$/.test(value)) return undefined;
  const minutes = Number(value);
  return minutes >= LIMITS.MTSS_STRATEGY_MINUTES_MIN && minutes <= LIMITS.MTSS_STRATEGY_MINUTES_MAX ? minutes : undefined;
}

export type StrategyFormErrors = Partial<Record<"name" | "overview" | "how_it_works" | "tiers" | "focus_areas" | "duration" | "tags", string>>;

// What is missing or wrong in a strategy: a name, an overview and how it works, a tier and a focus area, minutes that fit, and no tag twice.
export function strategyFormErrors(form: StrategyForm): StrategyFormErrors {
  const errors: StrategyFormErrors = {};
  const mark = (key: keyof StrategyFormErrors, message: string = StrategyCatalogText.FORM_NAME) => (errors[key] = message);
  if (form.name.trim() === "" || form.name.trim().length > LIMITS.MTSS_STRATEGY_NAME_MAX) mark("name");
  if (form.overview.trim() === "") mark("overview");
  if (form.how_it_works.trim() === "") mark("how_it_works");
  if (form.tiers.length === 0) mark("tiers");
  if (form.focus_area_ids.length === 0 || form.focus_area_ids.length > LIMITS.MTSS_STRATEGY_FOCUS_AREAS_MAX) mark("focus_areas");
  if (minutesOf(form.duration) === undefined) mark("duration", StrategyCatalogText.ERROR_DURATION);
  const tags = tagsOf(form.tags);
  if (tags.length > LIMITS.MTSS_STRATEGY_TAGS_MAX || new Set(tags).size !== tags.length) mark("tags", StrategyCatalogText.ERROR_TAGS);
  return errors;
}

export const hasStrategyErrors = (errors: StrategyFormErrors) => Object.keys(errors).length > 0;

export function strategyBody(form: StrategyForm): StrategyBody | null {
  const minutes = minutesOf(form.duration);
  if (minutes === undefined) return null;
  return {
    name: form.name.trim(),
    overview: form.overview.trim(),
    how_it_works: form.how_it_works.trim(),
    tiers: form.tiers,
    focus_area_ids: form.focus_area_ids,
    best_for: cleanPoints(form.best_for),
    steps: cleanPoints(form.steps),
    materials: cleanPoints(form.materials),
    duration_minutes: minutes,
    group_friendly: form.group_friendly,
    tags: tagsOf(form.tags),
  };
}

const sameSet = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((value) => right.includes(value));
const sameList = (left: readonly string[], right: readonly string[]) => left.length === right.length && left.every((value, index) => value === right[index]);

// Whether the form differs from the strategy it was opened from, so that Save is on only when it would change something.
export function strategyChanged(form: StrategyForm, strategy: MtssStrategyCatalog): boolean {
  const body = strategyBody(form);
  if (body === null) return true;
  return (
    body.name !== strategy.name ||
    body.overview !== strategy.overview ||
    body.how_it_works !== strategy.how_it_works ||
    body.duration_minutes !== strategy.duration_minutes ||
    body.group_friendly !== strategy.group_friendly ||
    !sameSet(body.tiers, strategy.tiers) ||
    !sameSet(body.focus_area_ids, strategy.focus_areas.map((area) => area.id)) ||
    !sameList(body.best_for, strategy.best_for) ||
    !sameList(body.steps, strategy.steps) ||
    !sameList(body.materials, strategy.materials) ||
    !sameList(body.tags, strategy.tags)
  );
}
