import { fetchFedcHistory } from "#lib/api/observation-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ObservationHistoryItem } from "#lib/validation/observation.ts";

// State of /observations/students/:id: the completed observations of one student, newest first.
export class StudentHistoryState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<ObservationHistoryItem[]>([]);
  readonly #studentId: string;

  constructor(studentId: string) {
    this.#studentId = studentId;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchFedcHistory(this.#studentId);
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data;
    this.status = LoadStatus.OK;
  }
}
