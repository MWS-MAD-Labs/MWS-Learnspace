<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { IepGoalListText, IepPeriodText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { weekLabel, weekReportTitle } from "#lib/utils/iep-evidence.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE } from "#lib/utils/iep-report.ts";
  import type { IepReportItem } from "#lib/validation/iep-report.ts";

  type Props = { studentId: string; week: string; report: IepReportItem | null; submitted: boolean; mayGenerate: boolean; mayDelete: boolean; saving: boolean; ongenerate: () => void; ondelete: () => void };

  let { studentId, week, report, submitted, mayGenerate, mayDelete, saving, ongenerate, ondelete }: Props = $props();
</script>

<section class="week-report" aria-labelledby="iep-week-report">
  <h2 id="iep-week-report" title={weekLabel(week)}>{weekReportTitle(week)}</h2>
  <p class="muted">{IepPeriodText.WEEK_REPORT_SOURCE}</p>
  {#if report}
    <p class="line">
      <Badge label={REPORT_STATUS_LABEL[report.status]} tone={REPORT_STATUS_TONE[report.status]} />
      <a href={iepReportRoute(studentId, report.id)}>{IepPeriodText.OPEN}</a>
      {#if submitted && mayGenerate}
        <Button label={IepPeriodText.GENERATE_AGAIN} variant={ButtonVariant.OUTLINE} loading={saving} onclick={ongenerate} />
      {/if}
      {#if submitted && mayDelete}
        <Button label={IepGoalListText.DELETE_REPORT} variant={ButtonVariant.GHOST} disabled={saving} onclick={ondelete} />
      {/if}
    </p>
    {#if !submitted}
      <p class="muted">{IepPeriodText.WEEK_REPORT_OPEN_AGAIN}</p>
    {/if}
  {:else if !submitted}
    <p class="muted">{IepPeriodText.WEEK_REPORT_HINT}</p>
  {:else if mayGenerate}
    <div><Button label={IepPeriodText.GENERATE} loading={saving} onclick={ongenerate} /></div>
  {:else}
    <p class="muted">{IepPeriodText.WEEK_REPORT_NONE}</p>
  {/if}
</section>

<style lang="scss">
  .week-report {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h2,
  p {
    margin: 0;
  }

  h2 {
    font-size: var(--text-md);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  a {
    color: var(--color-text);
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
