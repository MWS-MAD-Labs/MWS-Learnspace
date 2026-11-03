import { fetchClassStudents } from "#lib/api/academic-api.ts";
import { LoadStatus, StudentColumn } from "#lib/constants/academic.ts";
import { SortDirection } from "#lib/constants/ui.ts";
import { studentSearchTexts, studentSortValue, toClassStudentRow, type StudentTableRow } from "#lib/utils/academic.ts";
import { TableViewState } from "./table-view.svelte.ts";

export const DEFAULT_STUDENT_SORT = { key: StudentColumn.STUDENT, direction: SortDirection.ASC };

// State of the Students tab. The class header is loaded by the layout.
export class ClassDetailState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  rows = $state<StudentTableRow[]>([]);
  readonly classId: string;
  readonly view = new TableViewState<StudentTableRow>({
    rows: () => this.rows,
    searchTexts: studentSearchTexts,
    sortValue: studentSortValue,
    initialSort: DEFAULT_STUDENT_SORT,
  });

  constructor(classId: string) {
    this.classId = classId;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const students = await fetchClassStudents(this.classId);
    if (students.status !== LoadStatus.OK) {
      this.status = students.status;
      return;
    }
    this.rows = students.data.map(toClassStudentRow);
    this.status = LoadStatus.OK;
  }
}
