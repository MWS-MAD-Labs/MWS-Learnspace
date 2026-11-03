<script lang="ts">
  import RateBars from "#lib/components/charts/RateBars.svelte";
  import RecapPeriodBar from "#lib/components/recap/RecapPeriodBar.svelte";
  import { Button, EmptyState, Pagination, SearchInput, Select, Table } from "#lib/components/ui/index.ts";
  import { ClassFilterValue } from "#lib/constants/academic.ts";
  import { ClassAnalyticsText, ClassTableText, ChartText, RecapText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassAnalyticsState } from "#lib/stores/class-analytics.svelte.ts";
  import { analyticsCell, CLASS_ANALYTICS_COLUMNS, ClassAnalyticsColumn, isIncompleteDay } from "#lib/utils/class-analytics.ts";

  let { analytics }: { analytics: ClassAnalyticsState } = $props();

  const gradeOptions = $derived([
    { value: ClassFilterValue.ALL, label: ClassTableText.ALL_GRADES },
    ...analytics.gradeOptions.map((value) => ({ value, label: value })),
  ]);
  const unitOptions = $derived([
    { value: ClassFilterValue.ALL, label: ClassTableText.ALL_UNITS },
    ...analytics.unitOptions.map((value) => ({ value, label: value })),
  ]);
  const filtersChanged = $derived(
    Boolean(analytics.view.search || analytics.grade !== ClassFilterValue.ALL || analytics.unit !== ClassFilterValue.ALL),
  );
</script>

<div class="analytics">
  <RecapPeriodBar period={analytics.period} hideLabel />
  {#if analytics.truncated}
    <p class="note">{RecapText.TRUNCATED}</p>
  {/if}

  <div class="filters">
    <SearchInput
      id="analytics-search"
      label={ClassAnalyticsText.SEARCH_LABEL}
      placeholder={ClassAnalyticsText.SEARCH_PLACEHOLDER}
      maxlength={LIMITS.SEARCH_MAX}
      clearLabel={ClassAnalyticsText.CLEAR_SEARCH}
      value={analytics.view.search}
      oninput={(value) => analytics.view.setSearch(value)}
    />
    <Select id="analytics-grade" label={ClassTableText.GRADE} options={gradeOptions} value={analytics.grade} hideLabel onchange={(value) => analytics.setGrade(value)} />
    <Select id="analytics-unit" label={ClassTableText.UNIT} options={unitOptions} value={analytics.unit} hideLabel onchange={(value) => analytics.setUnit(value)} />
    {#if filtersChanged}
      <Button label={ClassTableText.RESET_FILTERS} variant={ButtonVariant.GHOST} onclick={() => analytics.resetFilters()} />
    {/if}
  </div>

  {#if analytics.view.filtered.length === 0}
    <EmptyState title={ClassAnalyticsText.NO_DATA} />
  {:else}
    <section class="summary" aria-labelledby="analytics-summary">
      <h2 id="analytics-summary">{ClassAnalyticsText.SUMMARY}</h2>
      <dl class="metrics">
        <div><dt>{ClassAnalyticsText.ATTENDANCE_RATE}</dt><dd>{analytics.totals.rate === null ? "-" : `${analytics.totals.rate}%`}</dd></div>
        <div><dt>{ClassAnalyticsText.RECORDING_COVERAGE}</dt><dd>{analytics.totals.coverage === null ? "-" : `${analytics.totals.coverage}%`}</dd></div>
        <div><dt>{ClassAnalyticsText.STUDENTS}</dt><dd>{analytics.totals.students}</dd></div>
        <div><dt>{ClassAnalyticsText.NOT_RECORDED}</dt><dd>{analytics.totals.summary.notRecorded}</dd></div>
      </dl>
    </section>

    <section class="chart" aria-labelledby="analytics-chart">
      <div class="heading">
        <h2 id="analytics-chart">{ChartText.COMPARISON_TITLE}</h2>
        <p>{ChartText.COMPARISON_HINT}</p>
      </div>
      {#if analytics.chart.rows.length > 0}
        <RateBars rows={analytics.chart.rows} />
      {:else}
        <p class="note">{ChartText.NO_DATA}</p>
      {/if}
      {#if analytics.chart.hidden > 0}
        <p class="note">{analytics.chart.hidden} {ChartText.CLASSES_HIDDEN}</p>
      {/if}
    </section>

    <div class="table">
      <Table
        columns={CLASS_ANALYTICS_COLUMNS}
        rows={analytics.view.slice.rows}
        rowKey={(row) => row.id}
        rowClass={(row) => (analytics.day && isIncompleteDay(row) ? "needs-attendance" : undefined)}
        caption={ClassAnalyticsText.TABLE}
        sort={analytics.view.sort}
        onsort={(key) => analytics.view.toggleSort(key)}
      >
        {#snippet cell(row, column)}
          {#if column.key === ClassAnalyticsColumn.CLASS}
            <span class="class-name">{row.name}</span>
          {:else}
            {analyticsCell(row, column.key)}
          {/if}
        {/snippet}
      </Table>
      <Pagination
        id="analytics"
        slice={analytics.view.slice}
        pageSize={analytics.view.pageSize}
        onpage={(page) => analytics.view.goTo(page)}
        onpagesize={(size) => analytics.view.setPageSize(size)}
      />
    </div>
  {/if}
</div>

<style lang="scss">
  .analytics,
  .summary,
  .chart,
  .table {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);

    :global(.field) {
      min-width: 10rem;
    }
  }

  .summary,
  .chart {
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h2 {
    font-size: var(--text-md);
  }

  .metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;

    div {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }

    dt {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }

    dd {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-xl);
      font-weight: 600;
    }
  }

  .heading p,
  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .class-name {
    font-weight: 600;
  }

  @include mobile {
    .metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
