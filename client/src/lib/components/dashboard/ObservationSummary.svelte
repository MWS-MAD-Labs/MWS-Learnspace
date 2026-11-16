<script lang="ts">
  import CountBars from "#lib/components/charts/CountBars.svelte";
  import StackedBars from "#lib/components/charts/StackedBars.svelte";
  import { EmptyState, ErrorState, InlineLoader, KpiTiles } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ObservationChartText, ObservationSummaryText } from "#lib/constants/copy.ts";
  import type { ObservationSummaryState } from "#lib/stores/observation-summary.svelte.ts";
  import { STATUS_LEGEND, statusRow, weekPoints } from "#lib/utils/observation-chart.ts";

  let { summary }: { summary: ObservationSummaryState } = $props();
</script>

<section class="summary" aria-labelledby="observation-summary-title">
  <div class="head">
    <h2 id="observation-summary-title">{ObservationSummaryText.TITLE}</h2>
  </div>

  {#if summary.data}
    {#if summary.empty}
      <EmptyState title={ObservationSummaryText.EMPTY} />
    {:else}
      <KpiTiles tiles={summary.tiles} />
      <div class="charts">
        <section class="card" aria-labelledby="observation-status-chart">
          <h3 id="observation-status-chart">{ObservationSummaryText.STATUS_CHART}</h3>
          <StackedBars title={ObservationSummaryText.STATUS_CHART} rows={[statusRow(summary.data)]} legend={STATUS_LEGEND} />
        </section>
        <section class="card" aria-labelledby="observation-week-chart">
          <h3 id="observation-week-chart">{ObservationSummaryText.WEEK_CHART}</h3>
          <CountBars title={ObservationSummaryText.WEEK_CHART} valueLabel={ObservationChartText.COMPLETED_VALUE} points={weekPoints(summary.data.completed_per_week)} />
        </section>
      </div>
    {/if}
  {:else if summary.status === LoadStatus.LOADING}
    <InlineLoader label={ObservationSummaryText.LOADING} />
  {:else}
    <ErrorState title={ObservationSummaryText.FAILED_TITLE} onretry={() => summary.reload()} />
  {/if}
</section>

<style lang="scss">
  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .charts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
  }

</style>
