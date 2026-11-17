import { fetchMtssPeople } from "#lib/api/mtss-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { MtssQuery } from "#lib/constants/api.ts";
import type { MtssPerson } from "#lib/validation/mtss.ts";

const PICK_SIZE = "25";

// A search for the people a case can be given to or share a team with. Asked when the person searches, not on every key.
export class MtssPersonPicker {
  query = $state("");
  people = $state<MtssPerson[]>([]);
  status = $state<LoadStatus>(LoadStatus.OK);
  #request = 0;

  constructor(private readonly role: "LEAD" | "MEMBER") {}

  async search(query = this.query) {
    this.query = query;
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchMtssPeople({ [MtssQuery.ROLE]: this.role, [MtssQuery.SEARCH]: query.trim(), [MtssQuery.SIZE]: PICK_SIZE });
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.people = result.data;
    this.status = LoadStatus.OK;
  }

  clear() {
    return this.search("");
  }
}
