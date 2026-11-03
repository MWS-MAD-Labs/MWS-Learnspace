import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import {
  RecapChoice,
  anchoredRange,
  canShiftAnchor,
  isAnchored,
  recapOptions,
  resolveRecapPeriod,
  shiftAnchor,
  type RecapBounds,
  type ResolvedPeriod,
} from "#lib/utils/recap-period.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import { defaultAttendanceDate, schoolToday } from "./attendance-day.svelte.ts";

// Which period is picked on a Recap page. The page reloads its data through onchange.
export class RecapPeriodState {
  year = $state<AcademicYear | null>(null);
  choice = $state<string>(RecapChoice.WEEK);
  anchor = $state(defaultAttendanceDate());
  customFrom = $state("");
  customTo = $state("");
  readonly #onchange: () => Promise<unknown> | unknown;

  constructor(onchange: () => Promise<unknown> | unknown, initialChoice: RecapChoice = RecapChoice.WEEK) {
    this.#onchange = onchange;
    this.choice = initialChoice;
  }

  readonly options = $derived(this.year ? recapOptions(this.year) : []);
  readonly bounds = $derived<RecapBounds | null>(this.year ? { yearStart: this.year.start_date, today: schoolToday() } : null);
  readonly anchored = $derived(isAnchored(this.choice));
  readonly periodLabel = $derived.by(() => {
    if (!this.bounds || !isAnchored(this.choice)) return "";
    const range = anchoredRange(this.choice, this.anchor);
    return `${range.from} - ${range.to}`;
  });
  readonly canGoBack = $derived(
    this.bounds !== null && isAnchored(this.choice) && canShiftAnchor(this.choice, this.anchor, -1, this.bounds),
  );
  readonly canGoForward = $derived(
    this.bounds !== null && isAnchored(this.choice) && canShiftAnchor(this.choice, this.anchor, 1, this.bounds),
  );

  // The active year is fetched once; it decides which periods exist.
  async ensureYear(): Promise<LoadStatus> {
    if (this.year) return LoadStatus.OK;
    const years = await fetchAcademicYears();
    if (years.status !== LoadStatus.OK) return years.status;
    this.year = years.data.find((year) => year.is_active) ?? null;
    return LoadStatus.OK;
  }

  // The dates to ask for, or why there is nothing to show yet. Null until the year is known.
  resolve(): ResolvedPeriod | null {
    if (!this.bounds) return null;
    return resolveRecapPeriod({
      choice: this.choice,
      anchor: this.anchor,
      customFrom: this.customFrom,
      customTo: this.customTo,
      options: this.options,
      bounds: this.bounds,
    });
  }

  setChoice(choice: string) {
    this.choice = choice;
    return this.#onchange();
  }

  shift(step: 1 | -1) {
    if (!isAnchored(this.choice)) return Promise.resolve();
    this.anchor = shiftAnchor(this.choice, this.anchor, step);
    return this.#onchange();
  }

  setFrom(value: string) {
    this.customFrom = value;
    return this.#onchange();
  }

  setTo(value: string) {
    this.customTo = value;
    return this.#onchange();
  }
}
