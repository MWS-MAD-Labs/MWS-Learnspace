<script lang="ts">
  import { Badge, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepClosingText, IepReportText, IepRunningText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import type { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, reportPeriodShort } from "#lib/utils/iep-report.ts";
  import { CLOSING_TITLE, CLOSING_TYPE, runningGoals } from "#lib/utils/iep-running.ts";
  import { reportHomeRoute } from "#lib/utils/iep.ts";
  import IepSummaryGoals from "./IepSummaryGoals.svelte";

  // What the plan gathered: the summary of the week looked at, always, and of the month, the middle of the semester and the semester when the week closes
  // them. Each is its goals in plain rows, with where its report stands and the way to its page.
  type Kind = "MONTH" | "MID_SEMESTER" | "SEMESTER";
  let { studentId, closing, running, onretry }: { studentId: string; closing: readonly Kind[]; running: IepRunningReportsState; onretry: () => void } = $props();

  const OPEN: Record<IepReportType, IepClosingText> = {
    [IepReportType.WEEKLY]: IepClosingText.OPEN_WEEK,
    [IepReportType.MONTHLY]: IepClosingText.OPEN_MONTH,
    [IepReportType.MID_SEMESTER]: IepClosingText.OPEN_MID_SEMESTER,
    [IepReportType.SEMESTER]: IepClosingText.OPEN_SEMESTER,
  };
  const entries = $derived([
    { type: IepReportType.WEEKLY, title: IepClosingText.WEEK, none: IepClosingText.WEEK_NONE },
    ...closing.map((kind) => ({ type: CLOSING_TYPE[kind], title: CLOSING_TITLE[kind], none: IepClosingText.NONE })),
  ].map((entry) => ({ ...entry, slot: running.slots.find((slot) => slot.type === entry.type) ?? null })));
</script>

{#if running.status === LoadStatus.OK}
  {#each entries as entry (entry.type)}
    {@const item = entry.slot?.item ?? null}
    {@const report = entry.slot ? running.detailOf(entry.slot) : null}
    <article class="summary" aria-label={entry.title}>
      <header class="head">
        <p class="sub">{entry.title}</p>
        {#if item}
          <span class="meta">{reportPeriodShort(item.period_start, item.period_end)}</span>
          <Badge label={item.in_progress ? IepRunningText.IN_PROGRESS : REPORT_STATUS_LABEL[item.status]} tone={REPORT_STATUS_TONE[item.status]} />
          <a class="open" href={reportHomeRoute(studentId, item)}>{OPEN[entry.type]}</a>
        {/if}
      </header>
      {#if !item}
        <p class="muted">{IepRunningText.NO_REPORT}. {entry.none}</p>
      {:else if report}
        <IepSummaryGoals goals={runningGoals(report)} />
      {/if}
    </article>
  {/each}
{:else if running.status === LoadStatus.UNAVAILABLE || running.status === LoadStatus.FORBIDDEN || running.status === LoadStatus.NOT_FOUND}
  <ErrorState title={IepReportText.FAILED_TITLE} {onretry} />
{:else}
  <InlineLoader label={IepRunningText.LABEL} />
{/if}

<style lang="scss">
  .summary {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    & + & {
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-4);
  }

  .sub {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .open {
    margin-inline-start: auto;
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
      text-underline-offset: 2px;
    }
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
