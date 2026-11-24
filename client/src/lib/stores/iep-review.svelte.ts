import { fetchIepStudents } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepQuery } from "#lib/constants/api.ts";
import { IepPlanStatus, IepQueue, IepReadiness } from "#lib/constants/iep.ts";
import { readyBlock } from "#lib/utils/iep.ts";
import type { IepStudent } from "#lib/validation/iep.ts";
import type { IepDesignState } from "./iep-design.svelte.ts";

// The review of the plans that wait to be marked ready: where the plan being read stands among them, the one that comes next, and
// marking the plan, after which the review goes on to the next.
export class IepReviewState {
  items = $state<IepStudent[]>([]);
  status = $state<LoadStatus>(LoadStatus.LOADING);
  marking = $state(false);

  constructor(private readonly student: IepDesignState) {}

  async load() {
    const result = await fetchIepStudents({ [IepQuery.QUEUE]: IepQueue.READY_TO_MARK, [IepQuery.PAGE]: "1", [IepQuery.SIZE]: "100" });
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data.items;
    this.status = LoadStatus.OK;
  }

  // The place of the student among those who wait, from 1; 0 when the student is not among them.
  get position(): number {
    return this.items.findIndex((item) => item.student.id === this.student.studentId) + 1;
  }

  get total(): number {
    return this.items.length;
  }

  // The next one after this student, or the first of the others when this is the last; null when nobody else waits.
  get next(): IepStudent | null {
    const others = this.items.filter((item) => item.student.id !== this.student.studentId);
    return this.items.slice(this.position).find((item) => item.student.id !== this.student.studentId) ?? others[0] ?? null;
  }

  // The one before this student among those who wait, or null at the first.
  get previous(): IepStudent | null {
    return this.position > 1 ? (this.items[this.position - 2] ?? null) : null;
  }

  // The review is for the person who marks plans, on a plan that is not closed.
  get visible(): boolean {
    return this.student.design?.can_manage === true && this.student.design.plan_status !== IepPlanStatus.CLOSED;
  }

  // The same rules as the server: a draft with an active goal and no note left open.
  get canMark(): boolean {
    const design = this.student.design;
    return !!design && design.plan_status === IepPlanStatus.DRAFT && readyBlock(design) === null && !this.marking && !this.student.saving;
  }

  // Marks the plan ready and says where the review goes: to the student who waits next, or back to the list when nobody does.
  async markReady(): Promise<IepStudent | null | false> {
    if (!this.canMark) return false;
    this.marking = true;
    await this.student.setReadiness(IepReadiness.READY);
    this.marking = false;
    if (this.student.design?.plan_status !== IepPlanStatus.READY) return false;
    const following = this.next;
    await this.load();
    return following;
  }
}
