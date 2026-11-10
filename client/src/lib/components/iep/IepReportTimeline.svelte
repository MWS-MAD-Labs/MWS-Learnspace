<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { IepOverviewText, IepStepText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, REPORT_TYPE_LABEL, reportPeriodLabel, reportsListHref } from "#lib/utils/iep-report.ts";
  import type { IepReportItem } from "#lib/validation/iep-report.ts";

  type Props = { studentId: string; reports: IepReportItem[]; noEvidenceYet: boolean };

  let { studentId, reports, noEvidenceYet }: Props = $props();

  const seeAll = $derived(reportsListHref(studentId, reports[0]?.report_type ?? IepReportType.WEEKLY));
</script>

<section class="card" aria-labelledby="iep-reports-card">
  <h2 id="iep-reports-card">{IepOverviewText.REPORTS}</h2>
  {#if reports.length === 0}
    <p class="muted">{noEvidenceYet ? IepStepText.REPORTS_NEED_EVIDENCE : IepOverviewText.NO_REPORTS}</p>
  {:else}
    <ol>
      {#each reports as item (item.id)}
        <li class="step" data-tone={REPORT_STATUS_TONE[item.status]}>
          <a class="row" href={iepReportRoute(studentId, item.id)}>
            <span>{REPORT_TYPE_LABEL[item.report_type]}: {reportPeriodLabel(item.report_type, item.period_start, item.period_end)}</span>
            <span class="tags">
              <Badge label={REPORT_STATUS_LABEL[item.status]} tone={REPORT_STATUS_TONE[item.status]} />
              {#if item.published_at}<span class="muted">{IepOverviewText.SHARED}</span>{/if}
            </span>
          </a>
        </li>
      {/each}
    </ol>
  {/if}
  <div class="links">
    <a href={seeAll}>{IepOverviewText.SEE_ALL_REPORTS}</a>
  </div>
</section>

<style lang="scss">
  .card {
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

  ol {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step {
    position: relative;
    padding-left: var(--space-4);
  }

  .step::before {
    content: "";
    position: absolute;
    left: 0;
    top: 0.45em;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--color-text-muted);
  }

  .step[data-tone="success"]::before {
    background: var(--color-success);
  }

  .step[data-tone="warning"]::before {
    background: var(--color-warning);
  }

  .step[data-tone="info"]::before {
    background: var(--color-info);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    color: var(--color-text);
    text-decoration: none;
  }

  .row:hover span:first-child {
    text-decoration: underline;
  }

  .tags {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
  }

  .links a {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
