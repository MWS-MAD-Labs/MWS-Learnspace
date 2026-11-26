<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepMonthlyText, IepRunningText } from "#lib/constants/copy.ts";
  import { iepWeeklyRoute } from "#lib/constants/routes.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, periodLabel } from "#lib/utils/iep-report.ts";
  import { WEEK_GAP_TEXT, type MonthWeekRow } from "#lib/utils/iep-running.ts";
  import { withWeek } from "#lib/utils/iep.ts";

  // The weeks of a month in rows of a label and its words: each has its place whether or not it has a report, and a week with none says why.
  let { studentId, rows }: { studentId: string; rows: MonthWeekRow[] } = $props();
</script>

<dl class="read" aria-label={IepMonthlyText.WEEKS_CAPTION}>
  {#each rows as row (row.start)}
    <div>
      <dt>{IepMonthlyText.WEEK} {row.number}</dt>
      <dd>
        <span class="line">
          <span class="dates">{periodLabel(row.start, row.end)}</span>
          {#if row.report}
            <Badge label={REPORT_STATUS_LABEL[row.report.status as keyof typeof REPORT_STATUS_LABEL] ?? row.report.status} tone={REPORT_STATUS_TONE[row.report.status as keyof typeof REPORT_STATUS_TONE] ?? BadgeTone.NEUTRAL} />
            <a class="link" href={withWeek(iepWeeklyRoute(studentId), row.start)}>{IepMonthlyText.OPEN_REPORT}</a>
          {:else}
            <Badge label={IepRunningText.NO_REPORT} tone={BadgeTone.NEUTRAL} />
            {#if row.gap}<span class="why">{WEEK_GAP_TEXT[row.gap]}</span>{/if}
            {#if row.plan}<a class="link" href={withWeek(iepWeeklyRoute(studentId), row.start)}>{IepMonthlyText.WRITE_WEEK}</a>{/if}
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

  .why {
    color: var(--color-text-muted);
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
