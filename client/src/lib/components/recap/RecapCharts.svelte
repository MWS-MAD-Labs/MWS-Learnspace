<script lang="ts">
  import StatusBars from "#lib/components/charts/StatusBars.svelte";
  import TrendChart from "#lib/components/charts/TrendChart.svelte";
  import { ChartText } from "#lib/constants/copy.ts";
  import { dailyComposition, dailyRates } from "#lib/utils/recap-chart.ts";
  import type { AttendanceRecap } from "#lib/validation/attendance.ts";

  // The picture of the table below it, for the same period.
  let { data }: { data: AttendanceRecap } = $props();

  const rates = $derived(dailyRates(data));
  const composition = $derived(dailyComposition(data));
  const hasData = $derived(rates.some((point) => point.rate !== null));
</script>

<section class="charts">
  {#if hasData}
    <figure>
      <figcaption>{ChartText.TREND_TITLE}</figcaption>
      <TrendChart points={rates} />
    </figure>
    <figure>
      <figcaption>{ChartText.COMPOSITION_TITLE}</figcaption>
      <StatusBars days={composition} />
    </figure>
  {:else}
    <p class="empty">{ChartText.NO_DATA}</p>
  {/if}
</section>

<style lang="scss">
  .charts {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-6);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  figure {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
  }

  figcaption {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .empty {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  @include mobile {
    .charts {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
