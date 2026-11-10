<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepOverviewText, IepStepText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, latestByColumn, reportPeriodLabel, reportPeriodShort, reportsListHref } from "#lib/utils/iep-report.ts";
  import type { IepReportItem } from "#lib/validation/iep-report.ts";

  type Props = { studentId: string; reports: IepReportItem[]; noEvidenceYet: boolean };

  let { studentId, reports, noEvidenceYet }: Props = $props();

  const columns = $derived(latestByColumn(reports));
</script>

<section class="columns" aria-label={IepOverviewText.REPORTS}>
  {#each columns as column (column.title)}
    <article class="column" aria-labelledby="iep-col-{column.type}">
      <h3 id="iep-col-{column.type}">{column.title}</h3>
      {#if column.report}
        <a class="period" href={iepReportRoute(studentId, column.report.id)}><span title={reportPeriodLabel(column.report.report_type, column.report.period_start, column.report.period_end)}>{reportPeriodShort(column.report.report_type, column.report.period_start, column.report.period_end)}</span></a>
        <p class="tags">
          <Badge label={REPORT_STATUS_LABEL[column.report.status]} tone={REPORT_STATUS_TONE[column.report.status]} />
          {#if column.report.published_at}<span class="muted">{IepOverviewText.SHARED}</span>{/if}
        </p>
      {:else}
        <p class="muted">{noEvidenceYet ? IepStepText.REPORTS_NEED_EVIDENCE : IepOverviewText.NO_REPORTS}</p>
      {/if}
      <a class="all" href={reportsListHref(studentId, column.type)}>{IepOverviewText.SEE_ALL_REPORTS}</a>
    </article>
  {/each}
</section>

<style lang="scss">
  .columns {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);

    @include mobile {
      grid-template-columns: 1fr;
    }
  }

  .column {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h3,
  p {
    margin: 0;
  }

  h3 {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .period {
    color: var(--color-text);
    font-size: var(--text-md);
    font-weight: 600;
    text-decoration: none;
  }

  .period:hover {
    text-decoration: underline;
  }

  .tags {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .all {
    margin-top: auto;
    padding-top: var(--space-2);
    color: var(--color-text);
    font-size: var(--text-sm);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
