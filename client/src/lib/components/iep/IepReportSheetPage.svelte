<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { onDestroy, onMount, untrack } from "svelte";
  import { goto } from "$app/navigation";
  import IepStudentWeeks from "./IepStudentWeeks.svelte";
  import PrintReport from "./print/PrintReport.svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, sheetOfReport } from "#lib/utils/iep-report.ts";
  import { iepAttachmentPath } from "#lib/constants/api.ts";
  import { reportFacts } from "#lib/utils/iep-report-sheet.ts";
  import { weekReportTarget } from "#lib/utils/iep.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // A report laid out for A4: seen here as the sheet, printed or saved as a PDF from the print dialog. Beside the sheet: what the report is,
  // what can be done with it, and for a weekly report the weeks, which open the sheet of that week.
  // The report and the student are fixed for the page: another report is another page (the route keys it by the report).
  let { studentId, reportId }: { studentId: string; reportId: string } = $props();

  /* svelte-ignore state_referenced_locally */
  const state = new IepReportState(reportId);
  const report = $derived(state.report);
  const student = useIepStudent();

  onMount(() => {
    state.load();
  });

  // The tab this sheet belongs to follows the type of the report, and the card of weeks stands on its week.
  $effect(() => {
    const shown = report;
    if (shown && student) untrack(() => void student.showReport(shown.report_type, shown.period_start));
  });
  onDestroy(() => {
    if (student) student.reportType = null;
  });

  async function pickWeek(day: string | null) {
    if (!student) return;
    await student.selectWeek(day);
    await goto(weekReportTarget(student.plans, studentId, student.weekLooked, true));
  }
</script>

<svelte:head>
  <title>{IepPrintText.TITLE}</title>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.OK && report}
    <div class="layout">
      <aside class="facts" aria-label={IepPrintText.SHEET_ABOUT}>
        <h2>{IepPrintText.SHEET_ABOUT}</h2>
        <dl>
          <div>
            <dt>{IepPrintText.SHEET_STATUS}</dt>
            <dd><Badge label={REPORT_STATUS_LABEL[report.status]} tone={REPORT_STATUS_TONE[report.status]} /></dd>
          </div>
          {#each reportFacts(report) as fact (fact.label)}
            <div>
              <dt>{fact.label}</dt>
              <dd>{fact.value}</dd>
            </div>
          {/each}
        </dl>
      </aside>
      <div class="print-sheet">
        <PrintReport report={sheetOfReport(report)} photoPath={iepAttachmentPath} />
      </div>
      <div class="side">
        <div class="actions" role="group" aria-label={IepPrintText.SHEET_ACTIONS}>
          <Button label={IepPrintText.PRINT} icon={Printer} variant={ButtonVariant.DEFAULT} onclick={() => window.print()} />
          <Button label={IepPrintText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(iepReportRoute(studentId, report.id))} />
        </div>
        {#if student && report.report_type === IepReportType.WEEKLY}<IepStudentWeeks onpick={(day) => pickWeek(day)} />{/if}
      </div>
    </div>
  {:else if state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
    <EmptyState title={IepReportText.FAILED_TITLE} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={IepReportText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  // The sheet in the middle and the cards beside it. Where the width does not hold both cards, the facts go under the actions on the right.
  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 12rem;
    grid-template-areas:
      "sheet side"
      "sheet facts"
      "sheet .";
    grid-template-rows: auto auto 1fr;
    gap: var(--space-4);
    align-items: start;

    @media (min-width: 1560px) {
      grid-template-columns: 12rem minmax(0, 210mm) 12rem;
      grid-template-areas: "facts sheet side";
      grid-template-rows: auto;
      justify-content: center;
    }

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
      grid-template-areas:
        "side"
        "facts"
        "sheet";
      grid-template-rows: auto;
    }
  }

  .facts {
    grid-area: facts;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  dl {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }

  .side {
    grid-area: side;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  // On screen the sheet is the width of the paper, so what is seen is what is printed.
  .print-sheet {
    grid-area: sheet;
    box-sizing: border-box;
    width: 210mm;
    max-width: 100%;
    margin: 0 auto;
    padding: 16mm;
    background: var(--color-surface-card);
    border: 1px solid var(--color-border-subtle);
    box-shadow: var(--shadow-xs);
  }
</style>
