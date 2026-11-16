<script lang="ts">
  import IepRunningReportCard from "#lib/components/iep/IepRunningReportCard.svelte";
  import { ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepClosingText, IepReportText, IepRunningText } from "#lib/constants/copy.ts";
  import type { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { CLOSING_TITLE, CLOSING_TYPE, type RunningSlot } from "#lib/utils/iep-running.ts";

  type Props = { studentId: string; closing: readonly ("MONTH" | "MID_SEMESTER" | "SEMESTER")[]; running: IepRunningReportsState; onretry: () => void };

  let { studentId, closing, running, onretry }: Props = $props();

  // The report of each period the week closes; a period that has none yet shows an empty card with the reason.
  const slots = $derived(
    closing.map((kind): RunningSlot => running.slots.find((slot) => slot.type === CLOSING_TYPE[kind]) ?? { type: CLOSING_TYPE[kind], title: CLOSING_TITLE[kind], item: null }),
  );
</script>

<section class="closing" aria-label={IepClosingText.INTRO}>
  <p class="intro">{IepClosingText.INTRO}</p>
  {#if running.status === LoadStatus.OK}
    {#each closing as kind, index (kind)}
      {@const slot = slots[index]!}
      <IepRunningReportCard {studentId} slot={{ ...slot, title: CLOSING_TITLE[kind] }} report={running.detailOf(slot)} emptyHint={IepClosingText.NONE} />
    {/each}
  {:else if running.status === LoadStatus.UNAVAILABLE || running.status === LoadStatus.FORBIDDEN || running.status === LoadStatus.NOT_FOUND}
    <ErrorState title={IepReportText.FAILED_TITLE} {onretry} />
  {:else}
    <InlineLoader label={IepRunningText.LABEL} />
  {/if}
</section>

<style lang="scss">
  .closing {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .intro {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
