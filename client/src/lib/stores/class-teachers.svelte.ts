import { fetchClassTeachers } from "#lib/api/roster-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassTeacher } from "#lib/validation/roster.ts";

// The teachers of one class, for its Teachers tab.
export class ClassTeachersState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  teachers = $state<ClassTeacher[]>([]);
  readonly classId: string;

  constructor(classId: string) {
    this.classId = classId;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchClassTeachers(this.classId);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.teachers = result.data;
    this.status = LoadStatus.OK;
  }
}
