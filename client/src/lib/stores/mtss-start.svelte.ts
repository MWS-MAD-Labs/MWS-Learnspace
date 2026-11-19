import { fetchInterventionOptions } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { MtssInterventionOptions } from "#lib/validation/mtss.ts";

// Whether a student of a class can have an intervention started for them by this person: the person may start one for some
// focus area, and the student does not already have one running for each of those.
export class MtssStartState {
  options = $state<MtssInterventionOptions | null>(null);
  readonly classId: string;

  constructor(classId: string) {
    this.classId = classId;
  }

  async load() {
    const result = await fetchInterventionOptions(this.classId);
    if (result.status === LoadStatus.OK) this.options = result.data;
  }

  canStart(studentId: string): boolean {
    if (this.options === null) return false;
    const running = this.options.students.find((entry) => entry.student_id === studentId)?.active_area_ids ?? [];
    return this.options.areas.some((area) => !running.includes(area.id));
  }
}
