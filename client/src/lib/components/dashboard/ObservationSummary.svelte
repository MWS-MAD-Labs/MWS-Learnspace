<script lang="ts">
  import { EmptyState, ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ObservationSummaryText } from "#lib/constants/copy.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import type { ObservationSummaryState } from "#lib/stores/observation-summary.svelte.ts";

  let { summary }: { summary: ObservationSummaryState } = $props();
</script>

<Panel title={ObservationSummaryText.TITLE} heading={PanelHeading.SECTION}>
  {#if summary.data}
    {#if summary.empty}
      <EmptyState title={ObservationSummaryText.EMPTY} />
    {:else}
      <dl class="rows" aria-label={ObservationSummaryText.STATUS_LIST}>
        {#each summary.rows as row (row.label)}
          <div class="row">
            <dt><span class="dot {row.tone}" aria-hidden="true"></span>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        {/each}
      </dl>
      <p class="note">{summary.note}</p>
    {/if}
  {:else if summary.status === LoadStatus.LOADING}
    <InlineLoader label={ObservationSummaryText.LOADING} />
  {:else}
    <ErrorState title={ObservationSummaryText.FAILED_TITLE} onretry={() => summary.reload()} />
  {/if}
</Panel>

<style lang="scss">
  .rows {
    margin: 0;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    min-height: 2.5rem;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  dt {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  dd {
    margin: 0;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .dot {
    width: 6px;
    height: 6px;
    border-radius: var(--radius-full);

    &.neutral {
      background: var(--color-text-placeholder);
    }

    &.warning {
      background: var(--color-warning);
    }

    &.danger {
      background: var(--color-danger);
    }

    &.success {
      background: var(--color-success);
    }
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
</style>
