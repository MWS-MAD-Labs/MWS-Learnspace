import { fetchSchoolHours } from "#lib/api/school-hour-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { SchoolHour } from "#lib/validation/school-hour.ts";

// The school hours of every unit, loaded once for the pages that show them. The clock asks it;
// a failed load only means the clock has no school times to show.
class SchoolHourCalendar {
  items = $state<SchoolHour[]>([]);
  loaded = $state(false);
  #loading: Promise<void> | null = null;

  ensureLoaded(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.#loading ??= this.reload();
    return this.#loading;
  }

  async reload() {
    const result = await fetchSchoolHours();
    if (result.status === LoadStatus.OK) this.items = result.data;
    this.loaded = true;
    this.#loading = null;
  }

  // After a manager changes the list, the clock follows without another request.
  set(items: SchoolHour[]) {
    this.items = items;
    this.loaded = true;
  }

  reset() {
    this.items = [];
    this.loaded = false;
    this.#loading = null;
  }
}

export const schoolHours = new SchoolHourCalendar();
