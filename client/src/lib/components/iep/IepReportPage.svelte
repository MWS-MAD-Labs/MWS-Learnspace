<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import IepReportPublication from "#lib/components/iep/IepReportPublication.svelte";
  import IepReportRevisionDialog from "#lib/components/iep/IepReportRevisionDialog.svelte";
  import IepReportDocument from "#lib/components/iep/IepReportDocument.svelte";
  import IepReportMonths from "#lib/components/iep/IepReportMonths.svelte";
  import IepReportNarrative from "#lib/components/iep/IepReportNarrative.svelte";
  import IepReportSection from "#lib/components/iep/IepReportSection.svelte";
  import IepReportTrail from "#lib/components/iep/IepReportTrail.svelte";
  import { Badge, Button, EmptyState, ErrorState, IconButton, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepReportPrintRoute, Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, preparedLine, reportPeriodLabel, reportSubtitle, reportTitle, groupWeeksByMonth, reportSectionNumbers, reportWeekNotes } from "#lib/utils/iep-report.ts";

  // The report is fixed for the page: another report is another page (the route keys it by the report).
  let { studentId, reportId }: { studentId: string; reportId: string } = $props();

  /* svelte-ignore state_referenced_locally */
  const state = new IepReportState(reportId);
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const report = $derived(state.report);
  // The narrative of a month or a semester is a section once it is written or the SE teacher may write it.
  const withNarrative = $derived(!!report && report.report_type !== IepReportType.WEEKLY && (report.current.snapshot.narrative?.trim() ? true : report.can_edit_narrative));
  const sectionNumbers = $derived(report ? reportSectionNumbers(report.current.snapshot, withNarrative) : { next: 1 });
  // The months of a report of a month or a semester, for the way to each; a week has one and needs none.
  const months = $derived(report && report.report_type !== IepReportType.WEEKLY ? groupWeeksByMonth(reportWeekNotes(report.current.snapshot)).map(({ month, title }) => ({ month, title })) : []);
  const student = useIepStudent();

  // The tab this report belongs to follows its type, and the card of weeks stands on its week.
  $effect(() => {
    const shown = report;
    if (shown && student) untrack(() => void student.showReport(shown.report_type, shown.period_start));
  });
  onDestroy(() => {
    if (student) student.reportType = null;
  });

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (allowed) state.load();
  });
</script>

{#if allowed}
  <section class="page">
    {#if state.status === LoadStatus.OK && report}
      <header class="bar">
        <div class="title">
          <div class="heading">
            <h1 title={reportPeriodLabel(report.period_start, report.period_end)}>{reportTitle(report.report_type)}</h1>
            <IconButton label={IepPrintText.PRINT} icon={Printer} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => goto(iepReportPrintRoute(studentId, report.id))} />
          </div>
          <p class="meta">
            <Badge label={REPORT_STATUS_LABEL[report.status]} tone={REPORT_STATUS_TONE[report.status]} />
            <span class="item">{reportSubtitle(report.period_start, report.period_end)}</span>
            <span class="item">{preparedLine(report.current.generated_by.name, report.current.generated_at, report.current.version_number)}</span>
          </p>
          {#if report.is_stale}<p class="warning" role="status">{IepReportText.STALE_REPORT}</p>{/if}
        </div>
        {#if report.can_review || report.can_submit}
          <div class="actions" style="--n: {report.can_review ? 2 : 1}">
            {#if report.can_review}
              <Button label={IepReportText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={state.saving} onclick={() => state.openRevision()} />
              <Button label={IepReportText.APPROVE} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.approve()} />
            {/if}
            {#if report.can_submit}
              <Button label={IepReportText.SUBMIT} size={ButtonSize.COMPACT} loading={state.saving} onclick={() => state.submit()} />
            {/if}
          </div>
        {/if}
      </header>
      {#if months.length > 1}<IepReportMonths {months} />{/if}
      <IepReportDocument snapshot={report.current.snapshot} {withNarrative}>
        {#snippet narrative()}<IepReportNarrative {state} />{/snippet}
      </IepReportDocument>
      <IepReportSection number={sectionNumbers.next} title={IepReportText.REVIEW_TRAIL} id="report-trail-section">
        <IepReportTrail reviews={report.reviews} titled={false} />
      </IepReportSection>
      <IepReportPublication {state} />
      <IepReportRevisionDialog {state} />
    {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
      <EmptyState title={IepReportText.FAILED_TITLE} />
    {:else if state.status === LoadStatus.UNAVAILABLE}
      <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => state.load()} />
    {:else}
      <InlineLoader label={IepReportText.LOADING} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .title {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .heading {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  // A dot between the parts of the line, not a comma.
  .item + .item::before {
    content: "";
    display: inline-block;
    width: 3px;
    height: 3px;
    margin-inline-end: var(--space-3);
    vertical-align: middle;
    background: var(--color-border-strong);
  }

  // The buttons the width of the card of the index of the semester: one by itself the whole width, two sharing it.
  .actions {
    display: grid;
    grid-template-columns: repeat(var(--n), minmax(0, 1fr));
    gap: var(--space-2);
    width: 12rem;
    flex: none;
  }

  .actions :global(button) {
    width: 100%;
  }

  @include below-desktop {
    .actions {
      width: 100%;
    }
  }

  .warning {
    margin: 0;
    padding: var(--space-3);
    border: 1px solid var(--color-warning);
    border-radius: var(--radius-md);
    color: var(--color-text);
    font-size: var(--text-sm);
  }
</style>
