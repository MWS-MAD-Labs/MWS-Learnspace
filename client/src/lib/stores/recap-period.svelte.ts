import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import {
  RecapChoice,
  anchoredRange,
  canShiftAnchor,
  choiceForTab,
  isAnchored,
  periodTitle,
  recapOptions,
  relativePeriodLabel,
  resolveRecapPeriod,
  semesterChoices,
  shiftAnchor,
  tabOf,
  tabsFor,
  type RecapBounds,
  type ResolvedPeriod,
} from "#lib/utils/recap-period.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import { lastSchoolDay } from "#lib/utils/school-date.ts";
import { defaultAttendanceDate, schoolToday } from "./attendance-day.svelte.ts";
import { holidays } from "./holidays.svelte.ts";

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
  readonly bounds = $derived<RecapBounds | null>(this.year
    ? { yearStart: this.year.start_date, today: this.year.end_date && this.year.end_date < schoolToday() ? this.year.end_date : schoolToday() }
    : null);
  readonly anchored = $derived(isAnchored(this.choice));
  // A single day is always a school day: a weekend or a holiday gives way to the school day before it.
  readonly day = $derived(this.choice === RecapChoice.DAY ? lastSchoolDay(this.anchor, holidays.isHoliday) : this.anchor);
  readonly tab = $derived(tabOf(this.choice));
  readonly tabs = $derived(tabsFor(this.options));
  readonly semesterOptions = $derived(semesterChoices(this.options));
  // "This Week", not a pair of dates; the dates are in periodTitle for a tooltip.
  readonly periodLabel = $derived(
    this.bounds && isAnchored(this.choice) ? relativePeriodLabel(this.choice, this.day, this.bounds.today) : "",
  );
  readonly periodTitle = $derived(this.bounds && isAnchored(this.choice) ? periodTitle(anchoredRange(this.choice, this.day)) : "");
  readonly canGoBack = $derived(
    this.bounds !== null && isAnchored(this.choice) && canShiftAnchor(this.choice, this.day, -1, this.bounds, holidays.isHoliday),
  );
  readonly canGoForward = $derived(
    this.bounds !== null && isAnchored(this.choice) && canShiftAnchor(this.choice, this.day, 1, this.bounds, holidays.isHoliday),
  );

  // The active year is fetched once; it decides which periods exist.
  async ensureYear(): Promise<LoadStatus> {
    if (this.year) return LoadStatus.OK;
    const years = await fetchAcademicYears();
    if (years.status !== LoadStatus.OK) return years.status;
    this.year = years.data.find((year) => year.is_active) ?? null;
    return LoadStatus.OK;
  }

  setYear(year: AcademicYear) {
    this.year = year;
    this.anchor = lastSchoolDay(this.bounds?.today ?? schoolToday(), holidays.isHoliday);
    this.choice = choiceForTab(this.tab, this.options, this.bounds?.today ?? schoolToday());
    this.customFrom = "";
    this.customTo = "";
  }

  // The dates to ask for, or why there is nothing to show yet. Null until the year is known.
  resolve(): ResolvedPeriod | null {
    if (!this.bounds) return null;
    return resolveRecapPeriod({
      choice: this.choice,
      anchor: this.day,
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

  // A tab picks the choice it starts with; the semester tab starts on the current semester.
  setTab(tab: string) {
    if (tab === this.tab) return Promise.resolve();
    return this.setChoice(choiceForTab(tab, this.options, schoolToday()));
  }

  shift(step: 1 | -1) {
    if (!isAnchored(this.choice)) return Promise.resolve();
    this.anchor = shiftAnchor(this.choice, this.day, step, holidays.isHoliday);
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
