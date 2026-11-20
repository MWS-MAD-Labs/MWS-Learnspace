<script lang="ts">
  import { InterventionStepText } from "#lib/constants/copy.ts";
  import type { MtssFrequency } from "#lib/constants/mtss.ts";
  import { checkInDates, reviewOn } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { start, weeks, frequency }: { start: string; weeks: number; frequency: MtssFrequency } = $props();

  // A long run of check-ins, such as every day for weeks, is counted instead of listed.
  const LIST_MAX = 24;
  const dates = $derived(checkInDates(start, weeks, frequency));
</script>

<section class="schedule" aria-label={InterventionStepText.CHECK_IN_SCHEDULE}>
  <h3>{InterventionStepText.CHECK_IN_SCHEDULE}</h3>
  <ul class="dates">
    <li><span class="date">{shortDateLabel(start)}</span> {InterventionStepText.STARTS}</li>
    {#if dates.length <= LIST_MAX}
      {#each dates as date (date)}
        <li><span class="date">{shortDateLabel(date)}</span> {InterventionStepText.CHECK_IN}</li>
      {/each}
    {:else}
      <li><span class="date">{dates.length}</span> {InterventionStepText.CHECK_INS_MANY}</li>
    {/if}
    <li><span class="date">{shortDateLabel(reviewOn(start, weeks))}</span> {InterventionStepText.REVIEW_LABEL}</li>
  </ul>
</section>

<style lang="scss">
  .schedule {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

  .dates {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: var(--space-1) var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: var(--text-sm);
  }

  .date {
    font-weight: 600;
  }
</style>
