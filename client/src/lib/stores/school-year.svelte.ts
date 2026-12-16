import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { periodMonthsOf, schoolYearMonths } from "#lib/utils/school-date.ts";

// The months of the active school year, read once: the lists of months follow the calendar of the school, July to June, and not the days since today.
// `months` holds only those with a monthly report: in the month a Mid Semester or Semester report is made (`periodMonths`) there is none.
class SchoolYearState {
  months = $state<string[]>([]);
  periodMonths = $state<string[]>([]);
  // Read, or tried: a page waits for it before it opens a month that may be one of a period.
  loaded = $state(false);
  #loading: Promise<void> | null = null;

  load(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.#loading ??= (async () => {
      const years = await fetchAcademicYears();
      if (years.status === LoadStatus.OK) {
        const active = years.data.find((year) => year.is_active) ?? null;
        this.periodMonths = periodMonthsOf(active);
        this.months = schoolYearMonths(active).filter((month) => !this.periodMonths.includes(month));
      }
      this.loaded = true;
      this.#loading = null;
    })();
    return this.#loading;
  }
}

export const schoolYear = new SchoolYearState();
