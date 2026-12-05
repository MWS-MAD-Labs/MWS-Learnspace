import { fetchIepWeekSend, sendIepWeek } from "#lib/api/iep-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekSendText } from "#lib/constants/copy.ts";
import { canSendWeek } from "#lib/utils/iep-week-send.ts";
import type { IepWeekSendRow } from "#lib/validation/iep.ts";
import { confirm } from "./confirm.svelte.ts";
import { toast } from "./toast.svelte.ts";

// The week of the SE teacher as it stands, and the one button that sends the students that are ready.
export class IepWeekSendState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  rows = $state<IepWeekSendRow[]>([]);
  sending = $state(false);
  refusal = $state<string | null>(null);
  #week = "";
  #request = 0;

  readonly canSend = $derived(canSendWeek(this.rows, this.sending));

  async load(week: string) {
    this.#week = week;
    const request = ++this.#request;
    this.status = LoadStatus.LOADING;
    const result = await fetchIepWeekSend(week);
    if (request !== this.#request) return;
    if (result.status !== LoadStatus.OK) {
      this.status = result.status;
      return;
    }
    this.rows = result.data.items;
    this.status = LoadStatus.OK;
  }

  async send() {
    if (!this.canSend) return;
    const sure = await confirm.ask({ title: IepWeekSendText.CONFIRM_TITLE, message: IepWeekSendText.CONFIRM_MESSAGE, confirmLabel: IepWeekSendText.CONFIRM });
    if (!sure) return;
    this.sending = true;
    this.refusal = null;
    const result = await sendIepWeek(this.#week);
    this.sending = false;
    if (result.status !== LoadStatus.OK) {
      this.refusal = "message" in result ? result.message : IepWeekSendText.SEND_FAILED;
      toast.error(this.refusal);
      return;
    }
    toast.success(IepWeekSendText.SENT);
    await this.load(this.#week);
  }
}
