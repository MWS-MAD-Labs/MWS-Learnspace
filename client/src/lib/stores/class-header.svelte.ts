import { fetchClasses } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { SchoolClass } from "#lib/validation/academic.ts";

// The class shown above the Students and Attendance tabs.
export class ClassHeaderState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  klass = $state<SchoolClass | null>(null);
  readonly classId: string;

  constructor(classId: string) {
    this.classId = classId;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const classes = await fetchClasses();
    if (classes.status !== LoadStatus.OK) {
      this.status = classes.status;
      return;
    }
    const klass = classes.data.find((item) => item.id === this.classId);
    this.klass = klass ?? null;
    this.status = klass ? LoadStatus.OK : LoadStatus.NOT_FOUND;
  }
}
