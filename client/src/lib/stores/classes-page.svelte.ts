import { fetchAcademicYears, fetchClasses, fetchMyAssignments, fetchMySupportStudents, type ApiResult } from "#lib/api/academic-api.ts";
import { fetchAttendanceOverview } from "#lib/api/attendance-api.ts";
import { ALL_CLASS_COLUMNS, ClassColumn, ClassFilterValue, LoadStatus, StudentColumn, TODAY_CLASS_COLUMNS } from "#lib/constants/academic.ts";
import { SortDirection } from "#lib/constants/ui.ts";
import {
  groupAssignmentsByClass,
  classesMeta,
  classSearchTexts,
  classSortValue,
  studentSearchTexts,
  studentSortValue,
  toAssignedClassRow,
  toClassTableRow,
  toSupportedStudentRow,
  todayByClass,
  type ClassToday,
  type StudentTableRow,
  type ClassTableRow,
} from "#lib/utils/academic.ts";
import { schoolToday } from "./attendance-day.svelte.ts";
import { TableViewState } from "./table-view.svelte.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";

// The first failure wins, but a redirect beats everything else.
export function combinedStatus(results: ApiResult<unknown>[]): LoadStatus {
  const failed = results.filter((result) => result.status !== LoadStatus.OK);
  if (failed.some((result) => result.status === LoadStatus.REDIRECTING)) return LoadStatus.REDIRECTING;
  return failed[0]?.status ?? LoadStatus.OK;
}

// State of the /classes page. All classes are loaded only for users who may see them.
export class ClassesPageState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  mine = $state<ClassTableRow[]>([]);
  all = $state<ClassTableRow[]>([]);
  academicYears = $state<AcademicYear[]>([]);
  academicYearId = $state("");
  grade = $state<ClassFilterValue | string>(ClassFilterValue.ALL);
  unit = $state<ClassFilterValue | string>(ClassFilterValue.ALL);
  supported = $state<StudentTableRow[]>([]);
  // Today's attendance per class, on a school day, for those who read every class. Null when it is not shown.
  today = $state<Map<string, ClassToday> | null>(null);
  readonly showAll: boolean;
  readonly #withToday: boolean;
  readonly supportedView = new TableViewState<StudentTableRow>({
    rows: () => this.supported,
    searchTexts: studentSearchTexts,
    sortValue: studentSortValue,
    initialSort: { key: StudentColumn.STUDENT, direction: SortDirection.ASC },
  });
  readonly mineView = new TableViewState<ClassTableRow>({
    rows: () => this.mine,
    searchTexts: classSearchTexts,
    sortValue: classSortValue,
    initialSort: { key: ClassColumn.NAME, direction: SortDirection.ASC },
  });
  readonly allView = new TableViewState<ClassTableRow>({
    rows: () => this.filteredAll,
    searchTexts: classSearchTexts,
    sortValue: classSortValue,
    initialSort: { key: ClassColumn.NAME, direction: SortDirection.ASC },
  });

  constructor(showAll: boolean, withToday = false) {
    this.showAll = showAll;
    this.#withToday = withToday;
  }

  // A section appears only when there is something for this user to put in it.
  readonly hasMine = $derived(this.mine.length > 0);
  readonly hasSupported = $derived(this.supported.length > 0);
  readonly isEmpty = $derived.by(() => !this.hasMine && !this.hasSupported && !this.showAll);
  readonly #activeYearId = $derived(this.academicYears.find((year) => year.is_active)?.id ?? null);
  // Today belongs to the active year only.
  readonly showsToday = $derived(this.today !== null && this.academicYearId === this.#activeYearId);
  readonly allColumns = $derived(this.showsToday ? [...ALL_CLASS_COLUMNS, ...TODAY_CLASS_COLUMNS] : ALL_CLASS_COLUMNS);
  readonly filteredAll = $derived.by(() =>
    this.all
      .filter(
        (row) =>
          (this.grade === ClassFilterValue.ALL || row.grade === this.grade) &&
          (this.unit === ClassFilterValue.ALL || (row.unit ?? "") === this.unit),
      )
      .map((row) => (this.showsToday ? { ...row, today: this.today?.get(row.id) } : row)),
  );
  readonly allMeta = $derived(classesMeta(this.academicYears.find((year) => year.id === this.academicYearId)?.name ?? null, this.filteredAll));
  readonly gradeOptions = $derived([...new Set(this.all.map((row) => row.grade))].sort());
  readonly unitOptions = $derived([...new Set(this.all.map((row) => row.unit).filter((unit): unit is string => unit !== null))].sort());

  async load() {
    this.status = LoadStatus.LOADING;
    if (this.showAll && this.#withToday) void this.#loadToday();
    const [mine, supported, years, all] = await Promise.all([
      fetchMyAssignments(),
      fetchMySupportStudents(),
      fetchAcademicYears(),
      this.showAll ? fetchClasses() : null,
    ]);
    const status = combinedStatus(all ? [mine, supported, years, all] : [mine, supported, years]);
    if (status !== LoadStatus.OK) {
      this.status = status;
      return;
    }
    const activeYear = years.status === LoadStatus.OK ? (years.data.find((year) => year.is_active) ?? null) : null;
    if (years.status === LoadStatus.OK) {
      this.academicYears = years.data;
      this.academicYearId = activeYear?.id ?? years.data[0]?.id ?? "";
    }
    if (mine.status === LoadStatus.OK) {
      this.mine = groupAssignmentsByClass(mine.data).map((entry) => ({
        ...toAssignedClassRow(entry),
        academicYearId: activeYear?.id ?? null,
        academicYear: activeYear?.name ?? null,
      }));
    }
    if (supported.status === LoadStatus.OK) this.supported = supported.data.map(toSupportedStudentRow);
    if (all?.status === LoadStatus.OK) this.all = all.data.map((klass) => toClassTableRow(klass, activeYear?.name ?? null));
    this.status = LoadStatus.OK;
  }

  // Today is extra and never holds the table back: if it cannot be read, or school is closed, the table goes on without it.
  async #loadToday() {
    const today = schoolToday();
    const overview = await fetchAttendanceOverview(today, today);
    this.today = overview.status === LoadStatus.OK && overview.data.school_days > 0 ? todayByClass(overview.data) : null;
  }

  async setAcademicYear(academicYearId: string) {
    if (!this.showAll || academicYearId === this.academicYearId) return;
    this.status = LoadStatus.LOADING;
    const result = await fetchClasses(academicYearId);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    const year = this.academicYears.find((item) => item.id === academicYearId) ?? null;
    this.academicYearId = academicYearId;
    this.all = result.data.map((klass) => toClassTableRow(klass, year?.name ?? null));
    this.resetClassFilters(false);
    this.status = LoadStatus.OK;
  }

  setGrade(value: string) {
    this.grade = value;
    this.allView.goTo(1);
  }

  setUnit(value: string) {
    this.unit = value;
    this.allView.goTo(1);
  }

  resetClassFilters(resetSearch = true) {
    this.grade = ClassFilterValue.ALL;
    this.unit = ClassFilterValue.ALL;
    if (resetSearch) this.allView.setSearch("");
    else this.allView.goTo(1);
  }
}
