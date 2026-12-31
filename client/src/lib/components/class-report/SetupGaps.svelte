<script lang="ts">
  import { ReportTrackerText } from "#lib/constants/class-report.ts";
  import { REPORT_REVIEW_PHASES_ROUTE } from "#lib/constants/routes.ts";

  // What waits for Report Setup, above a tracker. Nothing is shown when nothing does.
  let { gaps }: { gaps: readonly string[] } = $props();
</script>

{#if gaps.length > 0}
  <div class="gaps" role="status">
    <div>
      {#each gaps as gap (gap)}<p>{gap}</p>{/each}
    </div>
    <a href={REPORT_REVIEW_PHASES_ROUTE}>{ReportTrackerText.OPEN_SETUP}</a>
  </div>
{/if}

<style lang="scss">
  .gaps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2) var(--space-4);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-warning-soft);
    color: var(--color-warning);
    font-size: var(--text-sm);

    p {
      margin: 0;
    }
  }
</style>
