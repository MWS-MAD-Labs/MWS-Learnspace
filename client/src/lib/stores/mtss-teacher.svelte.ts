import { fetchMtssStudents } from "#lib/api/roster-api.ts";
import { fetchMyAssignments } from "#lib/api/academic-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { groupAssignmentsByClass } from "#lib/utils/academic.ts";
import { StudentRosterState } from "./student-roster.svelte.ts";

// What a teacher opens MTSS on: the students of every class they teach, or only those they support. The classes they teach are
// known first, so a teacher with one class is not asked for twice.
export class MtssTeacherState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  classes = $state<{ id: string; name: string }[]>([]);
  readonly roster = new StudentRosterState(fetchMtssStudents, () => (this.classes.length === 1 ? this.classes[0]!.id : null));

  async load() {
    this.status = LoadStatus.LOADING;
    const mine = await fetchMyAssignments();
    if (mine.status === LoadStatus.OK) {
      this.classes = groupAssignmentsByClass(mine.data)
        .map((entry) => ({ id: entry.class.id, name: entry.class.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
    }
    this.status = mine.status === LoadStatus.OK || mine.status === LoadStatus.FORBIDDEN ? LoadStatus.OK : mine.status;
    if (this.status === LoadStatus.OK) await this.roster.load();
  }
}
