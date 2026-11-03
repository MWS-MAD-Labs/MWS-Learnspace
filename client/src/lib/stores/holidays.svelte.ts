import { fetchHolidays } from "#lib/api/holiday-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { Holiday } from "#lib/validation/holiday.ts";

// The school holidays of the active year, loaded once for the whole app. The calendar, the arrows between
// days and the default day all ask it, so none of them offers a day that has no school.
class HolidayCalendar {
  items = $state<Holiday[]>([]);
  // True once the first load has finished, whether or not it worked.
  loaded = $state(false);
  #loading: Promise<void> | null = null;

  // Arrow functions, so they can be handed to helpers that take a plain check.
  isHoliday = (date: string) => this.items.some((holiday) => holiday.start_date <= date && date <= holiday.end_date);

  nameOn = (date: string): string | null => this.items.find((holiday) => holiday.start_date <= date && date <= holiday.end_date)?.name ?? null;

  // The server refuses attendance on a holiday anyway, so a list that did not load only costs the early hint.
  ensureLoaded(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    this.#loading ??= this.reload();
    return this.#loading;
  }

  async reload() {
    const result = await fetchHolidays();
    if (result.status === LoadStatus.OK) this.items = result.data;
    this.loaded = true;
    this.#loading = null;
  }

  // After the manager changes the list, the calendar follows without another request.
  set(items: Holiday[]) {
    this.items = items;
    this.loaded = true;
  }

  reset() {
    this.items = [];
    this.loaded = false;
    this.#loading = null;
  }
}

export const holidays = new HolidayCalendar();
