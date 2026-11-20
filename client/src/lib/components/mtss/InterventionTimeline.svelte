<script lang="ts">
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssFrequency } from "#lib/constants/mtss.ts";
  import { checkInDates, reviewOn } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { start, weeks, frequency }: { start: string; weeks: number; frequency: MtssFrequency } = $props();

  // A long run of check-ins, such as every day for weeks, is counted instead of drawn.
  const DRAW_MAX = 24;
  const dates = $derived(checkInDates(start, weeks, frequency));
</script>

<section class="timeline" aria-label={InterventionStepText.CHECK_IN_SCHEDULE}>
  <h3>{InterventionStepText.CHECK_IN_SCHEDULE}</h3>
  <ol class="line">
    <li class="start"><span class="dot"></span><span class="date">{shortDateLabel(start)}</span><span class="what">{InterventionStepText.STARTS}</span></li>
    {#if dates.length <= DRAW_MAX}
      {#each dates as date (date)}
        <li><span class="dot"></span><span class="date">{shortDateLabel(date)}</span><span class="what">{InterventionStepText.CHECK_IN}</span></li>
      {/each}
    {:else}
      <li class="many"><span class="dot"></span><span class="date">{dates.length}</span><span class="what">{InterventionStepText.CHECK_INS_MANY}</span></li>
    {/if}
    <li class="end"><span class="dot"></span><span class="date">{shortDateLabel(reviewOn(start, weeks))}</span><span class="what">{InterventionStepText.REVIEW_LABEL}</span></li>
  </ol>
</section>

<style lang="scss">
  .timeline {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .line {
    display: flex;
    gap: var(--space-4);
    margin: 0;
    padding: 0 0 var(--space-2);
    overflow-x: auto;
    border-bottom: 2px solid var(--color-border);
    list-style: none;
  }

  li {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    min-width: 4rem;
    font-size: var(--text-sm);
  }

  .dot {
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 50%;
    background: var(--color-primary);
  }

  .start .dot,
  .end .dot {
    width: 1rem;
    height: 1rem;
  }

  .end .dot {
    background: var(--color-success);
  }

  .date {
    font-weight: 600;
  }

  .what {
    color: var(--color-text-muted);
  }
</style>
