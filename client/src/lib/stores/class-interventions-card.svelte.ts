import { fetchInterventions } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import { MtssInterventionStatus } from "#lib/constants/mtss.ts";
import { DEFAULT_PAGE_SIZE } from "#lib/constants/ui.ts";
import type { MtssIntervention } from "#lib/validation/mtss.ts";

// The interventions card of the class Overview: the active interventions of the class, the first page of them, and how many there are.
export class ClassInterventionsCardState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  items = $state<MtssIntervention[]>([]);
  total = $state(0);
  readonly classId: string;

  constructor(classId: string) {
    this.classId = classId;
  }

  async load() {
    this.status = LoadStatus.LOADING;
    const result = await fetchInterventions({ [MtssQuery.CLASS_ID]: this.classId, [MtssQuery.STATUS]: MtssInterventionStatus.ACTIVE, [MtssQuery.PAGE]: "1", [MtssQuery.SIZE]: DEFAULT_PAGE_SIZE });
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.items = result.data.items;
    this.total = result.data.paging.total;
    this.status = LoadStatus.OK;
  }
}
