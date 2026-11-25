<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import type { IepReport } from "#lib/validation/iep-report.ts";
  import IepReportRevisionDialog from "./IepReportRevisionDialog.svelte";

  // The decision on a report waiting for review, where the report is told: the coordinator approves it or asks for a revision without going to
  // the page of the report. It is for one report, as the card read it; another report is another one of these.
  let { report, onchanged }: { report: IepReport; onchanged: () => void } = $props();

  /* svelte-ignore state_referenced_locally */
  const state = new IepReportState(report.id);
  /* svelte-ignore state_referenced_locally */
  state.report = report;
  const waitingFor = $derived(state.report?.status);

  // What the decision changed is for the card to read again.
  let seen: string | undefined;
  $effect(() => {
    const now = waitingFor;
    if (seen !== undefined && now !== seen) onchanged();
    seen = now;
  });
</script>

{#if state.report?.can_review}
  <div class="review">
    <Button label={IepReportText.APPROVE} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.approve()} />
    <Button label={IepReportText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={state.saving} onclick={() => state.openRevision()} />
  </div>
  <IepReportRevisionDialog {state} />
{/if}

<style lang="scss">
  .review {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
