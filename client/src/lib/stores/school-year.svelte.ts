import { fetchAcademicYears } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { schoolYearMonths } from "#lib/utils/school-date.ts";

// The months of the active school year, read once: the lists of months follow the calendar of the school, July to June, and not the days since today.
class SchoolYearState {
  months = $state<string[]>([]);
  #loading: Promise<void> | null = null;

  load(): Promise<void> {
    if (this.months.length > 0) return Promise.resolve();
    this.#loading ??= (async () => {
      const years = await fetchAcademicYears();
      if (years.status === LoadStatus.OK) this.months = schoolYearMonths(years.data.find((year) => year.is_active) ?? null);
      this.#loading = null;
    })();
    return this.#loading;
  }
}

export const schoolYear = new SchoolYearState();
