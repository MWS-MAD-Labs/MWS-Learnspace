<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { guardianReportRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { reportPeriodLabel, reportPeriodShort, reportTitle } from "#lib/utils/iep-report.ts";
  import type { GuardianReportItem } from "#lib/validation/guardian.ts";

  let { items }: { items: GuardianReportItem[] } = $props();
</script>

<ul class="list">
  {#each items as item (item.id)}
    <li>
      <a class="row" href={guardianReportRoute(item.id)}>
        <span class="main">
          <strong class="name">{item.student.full_name}</strong>
          <span class="muted" title={reportPeriodLabel(item.report_type, item.period_start, item.period_end)}>{reportTitle(item.report_type)}, {reportPeriodShort(item.report_type, item.period_start, item.period_end)}</span>
        </span>
        {#if item.acknowledged_at}
          <Badge label={GuardianText.READ} tone={BadgeTone.NEUTRAL} />
        {:else}
          <Badge label={GuardianText.NEW} tone={BadgeTone.PRIMARY} />
        {/if}
      </a>
    </li>
  {/each}
</ul>

<style lang="scss">
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: inherit;
    text-decoration: none;
  }

  .row:hover {
    border-color: var(--color-primary);
  }

  .name {
    font-size: var(--text-md);
  }

  .main {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
