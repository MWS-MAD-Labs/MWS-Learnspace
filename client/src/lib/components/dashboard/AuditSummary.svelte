<script lang="ts">
  import { ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { AuditSummaryText } from "#lib/constants/copy.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import type { AuditSummaryState } from "#lib/stores/audit-summary.svelte.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";

  let { summary }: { summary: AuditSummaryState } = $props();
</script>

<Panel title={AuditSummaryText.TITLE} heading={PanelHeading.SECTION}>
  {#if summary.activity}
    {#if summary.activity.weekStart}<p class="note">{AuditSummaryText.WEEK_OF} {shortDateLabel(summary.activity.weekStart)}</p>{/if}
    <ul class="rows" aria-label={AuditSummaryText.ACTIVITY_LIST}>
      {#each summary.activity.rows as row (row.label)}
        <li>
          <span class="line"><span>{row.label}</span><span class="value">{row.value}</span></span>
          <span class="track" aria-hidden="true"><span class="fill" class:lead={row.lead} style:width="{row.share}%"></span></span>
        </li>
      {/each}
    </ul>
  {:else if summary.status === LoadStatus.LOADING}
    <InlineLoader label={AuditSummaryText.LOADING} />
  {:else}
    <ErrorState title={AuditSummaryText.FAILED_TITLE} onretry={() => summary.reload()} />
  {/if}
</Panel>

<style lang="scss">
  .note {
    margin: calc(-1 * var(--space-2)) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;

    li {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
  }

  .line {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .value {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .track {
    height: 4px;
    border-radius: 2px;
    background: var(--color-surface-sunken);
  }

  .fill {
    display: block;
    height: 4px;
    border-radius: 2px;
    background: var(--color-text-placeholder);

    &.lead {
      background: var(--color-primary);
    }
  }
</style>
