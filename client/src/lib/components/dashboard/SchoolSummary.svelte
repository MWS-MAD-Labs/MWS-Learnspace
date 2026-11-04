<script lang="ts">
  import RecapCharts from "#lib/components/recap/RecapCharts.svelte";
  import RecapPeriodBar from "#lib/components/recap/RecapPeriodBar.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { ClassFilterValue, LoadStatus } from "#lib/constants/academic.ts";
  import { ClassTableText, RecapText, SchoolSummaryText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { SchoolSummaryState } from "#lib/stores/school-summary.svelte.ts";
  import SummaryKpis from "./SummaryKpis.svelte";

  let { summary }: { summary: SchoolSummaryState } = $props();

  const unitOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_UNITS }, ...summary.unitOptions]);
  const gradeOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_GRADES }, ...summary.gradeOptions]);
  // The period bar and filters stay while a new answer loads, so the controls do not jump.
  const shown = $derived(summary.status === LoadStatus.OK || (summary.status === LoadStatus.LOADING && summary.data !== null));
</script>

<section class="summary" aria-labelledby="school-summary-title">
  <h2 id="school-summary-title">{SchoolSummaryText.TITLE}</h2>

  {#if summary.period.year}
    <div class="controls">
      <RecapPeriodBar period={summary.period} hideLabels />
      <div class="filters">
        <div class="wide-filter"><Select id="summary-year" label={ClassTableText.ACADEMIC_YEAR} hideLabel options={summary.yearOptions} value={summary.year?.id ?? ""} onchange={(value) => summary.setYear(value)} /></div>
        <div class="wide-filter"><Select id="summary-unit" label={ClassTableText.UNIT} hideLabel options={unitOptions} value={summary.unit} onchange={(value) => summary.setUnit(value)} /></div>
        <div class="wide-filter"><Select id="summary-grade" label={ClassTableText.GRADE} hideLabel options={gradeOptions} value={summary.grade} onchange={(value) => summary.setGrade(value)} /></div>
        {#if summary.filtered}
          <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => summary.resetFilters()} />
        {/if}
      </div>
    </div>
  {/if}

  {#if summary.status === LoadStatus.LOADING && summary.data !== null}
    <InlineLoader label={SchoolSummaryText.LOADING} />
  {/if}

  {#if shown && summary.data && summary.kpis}
    {#if summary.truncated}
      <p class="note">{RecapText.TRUNCATED}</p>
    {/if}
    {#if summary.empty}
      <EmptyState title={SchoolSummaryText.NO_CLASSES} />
    {:else}
      <SummaryKpis kpis={summary.kpis} />
      <RecapCharts rates={summary.ratePoints} composition={summary.compositionPoints} />
    {/if}
  {:else if summary.status === LoadStatus.INVALID}
    <EmptyState title={summary.message ?? RecapText.NO_YEAR} />
  {:else if summary.status === LoadStatus.UNAVAILABLE || summary.status === LoadStatus.FORBIDDEN || summary.status === LoadStatus.NOT_FOUND}
    <ErrorState title={SchoolSummaryText.FAILED_TITLE} onretry={() => summary.reload()} />
  {:else}
    <InlineLoader label={SchoolSummaryText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .wide-filter {
    width: 13rem;
    max-width: 100%;
  }

  .wide-filter :global(.field),
  .wide-filter :global(.trigger) {
    width: 100%;
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
