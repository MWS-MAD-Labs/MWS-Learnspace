<script lang="ts">
  import { EmptyState, ErrorState, InlineLoader, KpiTiles, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ObservationSummaryText } from "#lib/constants/copy.ts";
  import { Route } from "#lib/constants/routes.ts";
  import type { ObservationSummaryState } from "#lib/stores/observation-summary.svelte.ts";
  import { OBSERVATION_SUMMARY_COLUMNS, teacherCell } from "#lib/utils/observation-summary.ts";

  let { summary }: { summary: ObservationSummaryState } = $props();
</script>

<section class="summary" aria-labelledby="observation-summary-title">
  <div class="head">
    <h2 id="observation-summary-title">{ObservationSummaryText.TITLE}</h2>
    <a href={Route.OBSERVATIONS}>{ObservationSummaryText.OPEN}</a>
  </div>

  {#if summary.data}
    {#if summary.empty}
      <EmptyState title={ObservationSummaryText.EMPTY} />
    {:else}
      <KpiTiles tiles={summary.tiles} />
      {#if summary.data.teachers.length > 0}
        {#if summary.data.truncated}
          <p class="note">{ObservationSummaryText.TRUNCATED}</p>
        {/if}
        <Table
          columns={OBSERVATION_SUMMARY_COLUMNS}
          rows={summary.data.teachers}
          rowKey={(teacher) => teacher.person_id}
          caption={ObservationSummaryText.TEACHERS_CAPTION}
        >
          {#snippet cell(teacher, column)}
            {teacherCell(teacher, column.key)}
          {/snippet}
        </Table>
      {/if}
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

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
