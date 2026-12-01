import { fetchClassSubjects } from "#lib/api/roster-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassSubject } from "#lib/validation/roster.ts";

// The subjects of one class, for its Subjects tab.
export class ClassSubjectsState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  subjects = $state<ClassSubject[]>([]);
  readonly classId: string;

  constructor(classId: string) {
    this.classId = classId;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchClassSubjects(this.classId);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.subjects = result.data;
    this.status = LoadStatus.OK;
  }
}
