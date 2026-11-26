<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepMidText } from "#lib/constants/copy.ts";
  import { iepMonthlyRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import type { MonthRow } from "#lib/utils/iep-running.ts";
  import { withWeek } from "#lib/utils/iep.ts";

  // The months of the mid semester in rows of a label and its words: each says where its monthly report stands, since the report of the middle of
  // the semester waits for all of them.
  let { studentId, rows }: { studentId: string; rows: MonthRow[] } = $props();
</script>

<dl class="read" aria-label={IepMidText.MONTHS_CAPTION}>
  {#each rows as row (row.month)}
    <div>
      <dt>{row.label}</dt>
      <dd>
        <span class="line">
          {#if row.item}
            <Badge label={REPORT_STATUS_LABEL[row.item.status]} tone={REPORT_STATUS_TONE[row.item.status]} />
            <a class="link" href={withWeek(iepMonthlyRoute(studentId), row.item.period_start)}>{IepMidText.OPEN_MONTH}</a>
          {:else}
            <Badge label={IepMidText.NO_MONTHLY} tone={BadgeTone.NEUTRAL} />
          {/if}
        </span>
      </dd>
    </div>
  {/each}
</dl>

<style lang="scss">
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }
</style>
