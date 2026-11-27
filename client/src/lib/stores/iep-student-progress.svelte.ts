import { fetchStudentProgress } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { IepStudentProgress } from "#lib/validation/iep.ts";

// The whole school year of the goals of a student, for the overview: read once when the overview is opened.
export class IepStudentProgressState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  data = $state<IepStudentProgress | null>(null);

  constructor(readonly studentId: string) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchStudentProgress(this.studentId);
    this.data = result.status === LoadStatus.OK ? result.data : null;
    this.status = result.status;
  }
}
