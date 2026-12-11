<script lang="ts">
  import StatusRows from "#lib/components/charts/StatusRows.svelte";
  import TrendChart from "#lib/components/charts/TrendChart.svelte";
  import RecapPeriodBar from "#lib/components/recap/RecapPeriodBar.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, Panel, Section, Select, StatRow } from "#lib/components/ui/index.ts";
  import { ClassFilterValue, LoadStatus } from "#lib/constants/academic.ts";
  import { ChartText, ClassTableText, RecapText, SchoolSummaryText } from "#lib/constants/copy.ts";
  import { classAttendanceRoute, Route } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { SchoolSummaryState } from "#lib/stores/school-summary.svelte.ts";

  let { summary }: { summary: SchoolSummaryState } = $props();

  const unitOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_UNITS }, ...summary.unitOptions]);
  const gradeOptions = $derived([{ value: ClassFilterValue.ALL, label: ClassTableText.ALL_GRADES }, ...summary.gradeOptions]);
  // The period bar and filters stay while a new answer loads, so the controls do not jump.
  const shown = $derived(summary.status === LoadStatus.OK || (summary.status === LoadStatus.LOADING && summary.data !== null));
  const progress = $derived(summary.progress);
</script>

<Section title={SchoolSummaryText.TITLE}>
  {#snippet actions()}
    {#if summary.period.year}
      <div class="controls">
        <RecapPeriodBar period={summary.period} hideLabels />
        <div class="filter"><Select id="summary-year" label={ClassTableText.ACADEMIC_YEAR} hideLabel options={summary.yearOptions} value={summary.year?.id ?? ""} onchange={(value) => summary.setYear(value)} /></div>
        <div class="filter"><Select id="summary-grade" label={ClassTableText.GRADE} hideLabel options={gradeOptions} value={summary.grade} onchange={(value) => summary.setGrade(value)} /></div>
        <div class="filter"><Select id="summary-unit" label={ClassTableText.UNIT} hideLabel options={unitOptions} value={summary.unit} onchange={(value) => summary.setUnit(value)} /></div>
        {#if summary.filtered}
          <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => summary.resetFilters()} />
        {/if}
      </div>
    {/if}
  {/snippet}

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
      <StatRow stats={summary.stats} />
      <div class="grid">
        <Panel title={ChartText.TREND_TITLE} wide>
          {#if summary.hasRecords}
            <TrendChart points={summary.ratePoints} />
          {:else}
            <p class="muted">{ChartText.NO_DATA}</p>
          {/if}
        </Panel>
        {#if progress}
          <Panel title={SchoolSummaryText.STILL_TO_RECORD} meta="{progress.classesComplete} {SchoolSummaryText.OF} {progress.classesTotal} {SchoolSummaryText.COMPLETE}">
            {#if progress.incomplete.length === 0}
              <p class="muted">{SchoolSummaryText.ALL_RECORDED}</p>
            {:else}
              <ul class="pending" aria-label={SchoolSummaryText.STILL_TO_RECORD_LABEL}>
                {#each progress.incomplete as row (row.id)}
                  <li>
                    <a href={classAttendanceRoute(row.id)}>{row.name}</a>
                    <span class="muted">{row.notRecorded} {SchoolSummaryText.NOT_RECORDED_COUNT}</span>
                  </li>
                {/each}
              </ul>
              {#if progress.hidden > 0}<p class="muted">{progress.hidden} {SchoolSummaryText.MORE_CLASSES}</p>{/if}
            {/if}
            <a class="all" href={Route.CLASSES} aria-label={SchoolSummaryText.ALL_CLASSES_LABEL} title={SchoolSummaryText.ALL_CLASSES_LABEL}>{SchoolSummaryText.ALL_CLASSES}</a>
          </Panel>
        {/if}
      </div>
      {#if summary.hasRecords}
        <Panel title={ChartText.COMPOSITION_TITLE}>
          <StatusRows rows={summary.breakdown} />
        </Panel>
      {/if}
    {/if}
  {:else if summary.status === LoadStatus.INVALID}
    <EmptyState title={summary.message ?? RecapText.NO_YEAR} />
  {:else if summary.status === LoadStatus.UNAVAILABLE || summary.status === LoadStatus.FORBIDDEN || summary.status === LoadStatus.NOT_FOUND}
    <ErrorState title={SchoolSummaryText.FAILED_TITLE} onretry={() => summary.reload()} />
  {:else}
    <InlineLoader label={SchoolSummaryText.LOADING} />
  {/if}
</Section>

<style lang="scss">
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);

    :global(.bar) {
      align-items: center;
      gap: var(--space-3);
    }
  }

  .filter :global(.trigger) {
    min-width: 8rem;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);

      :global(.panel.wide) {
        grid-column: auto;
      }
    }
  }

  .pending {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-height: 2.75rem;
      border-bottom: 1px solid var(--color-border-subtle);
    }

    a {
      font-weight: 600;
    }
  }

  .all {
    font-weight: 500;
  }

  .muted,
  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  li .muted {
    font-variant-numeric: tabular-nums;
  }
</style>
