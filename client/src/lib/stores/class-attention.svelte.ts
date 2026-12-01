import { fetchClassAttention } from "#lib/api/roster-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ClassAttention } from "#lib/validation/roster.ts";

// The students of one class who need a look now, for its Overview.
export class ClassAttentionState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  students = $state<ClassAttention>([]);

  constructor(readonly classId: string) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchClassAttention(this.classId);
    if (result.status !== LoadStatus.OK) return void (this.status = result.status);
    this.students = result.data;
    this.status = LoadStatus.OK;
  }
}
