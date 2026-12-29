<script lang="ts">
  import { onMount } from "svelte";
  import CountBars from "#lib/components/charts/CountBars.svelte";
  import StackedBars from "#lib/components/charts/StackedBars.svelte";
  import OverviewGroup from "#lib/components/classes/OverviewGroup.svelte";
  import { AttentionList, EmptyState, ErrorState, InlineLoader, StatRow } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepOverviewText } from "#lib/constants/copy.ts";
  import { iepStudentRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { IepOverviewState } from "#lib/stores/iep-overview.svelte.ts";
  import { OVERVIEW_REASON_LABEL, REPORT_STATUS_LEGEND, overviewIsEmpty, overviewPeriod, reportRows, scorePoints, scoreTotal, workQueueRows } from "#lib/utils/iep-overview.ts";

  // The charts of all the students of the SE teacher together, and who needs attention.
  const overview = new IepOverviewState();

  onMount(() => void overview.load());
</script>

<section class="overview" aria-label={IepOverviewText.STUDENTS}>
  {#if overview.status === LoadStatus.LOADING}
    <InlineLoader label={IepOverviewText.LOADING} />
  {:else if overview.status !== LoadStatus.OK || !overview.data}
    <ErrorState title={IepOverviewText.FAILED} onretry={() => void overview.load()} />
  {:else if overviewIsEmpty(overview.data)}
    <EmptyState title={IepOverviewText.EMPTY} />
  {:else}
    {@const data = overview.data}
    {@const rows = reportRows(data)}
    {@const queue = workQueueRows(data)}
    <p class="period"><span>{IepOverviewText.PERIOD}</span> {overviewPeriod(data)}</p>
    <OverviewGroup id="iep-summary" title={IepOverviewText.SUMMARY}><StatRow stats={overview.tiles} /></OverviewGroup>
    <OverviewGroup id="iep-charts" title={IepOverviewText.CHARTS}>
      <div class="charts">
        <section class="card" aria-labelledby="iep-scores-chart">
          <h3 id="iep-scores-chart">{IepOverviewText.SCORES_TITLE}</h3>
          {#if scoreTotal(data) === 0}
            <p class="none">{IepOverviewText.SCORES_NONE}</p>
          {:else}
            <CountBars title={IepOverviewText.SCORES_TITLE} valueLabel={IepOverviewText.SCORES_VALUE} points={scorePoints(data)} />
          {/if}
        </section>
        <section class="card" aria-labelledby="iep-reports-chart">
          <h3 id="iep-reports-chart">{IepOverviewText.REPORTS_TITLE}</h3>
          {#if rows.length === 0}
            <p class="none">{IepOverviewText.REPORTS_NONE}</p>
          {:else}
            <StackedBars title={IepOverviewText.REPORTS_TITLE} {rows} legend={REPORT_STATUS_LEGEND} />
          {/if}
        </section>
      </div>
    </OverviewGroup>
    <OverviewGroup id="iep-work-queue" title={IepOverviewText.WORK_QUEUE_TITLE}>
      {#if queue.length === 0}
        <p class="none">{IepOverviewText.WORK_QUEUE_NONE}</p>
      {:else}
        <AttentionList
          items={queue.map((row) => ({
            id: row.student.id,
            name: row.student.full_name,
            href: iepStudentRoute(row.student.id),
            reasons: row.reasons.map((reason) => ({ key: reason, label: OVERVIEW_REASON_LABEL[reason], tone: BadgeTone.WARNING })),
          }))}
        />
      {/if}
    </OverviewGroup>
  {/if}
</section>

<style lang="scss">
  .overview {
    display: flex;
    flex-direction: column;
    gap: var(--space-8);
  }

  .period {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);

    span {
      color: var(--color-primary);
      font-weight: 600;
    }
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
    min-height: 8rem;
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    h3 {
      margin: 0;
      font-family: var(--font-heading);
      font-size: var(--text-md);
    }
  }

  .none {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
