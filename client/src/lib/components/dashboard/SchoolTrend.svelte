<script lang="ts">
  import TrendChart from "#lib/components/charts/TrendChart.svelte";
  import { DashboardText } from "#lib/constants/copy.ts";
  import type { DailyRate } from "#lib/utils/recap-chart.ts";

  let { points, failed }: { points: readonly DailyRate[]; failed: boolean } = $props();
</script>

<section class="block" aria-labelledby="school-trend-title">
  <h2 id="school-trend-title">{DashboardText.TREND_TITLE}</h2>
  {#if failed}
    <p>{DashboardText.TREND_FAILED}</p>
  {:else}
    <TrendChart {points} title={DashboardText.TREND_TITLE} rateLabel={DashboardText.COVERAGE} recordedLabel={DashboardText.RECORDED} />
  {/if}
</section>

<style lang="scss">
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  p {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
