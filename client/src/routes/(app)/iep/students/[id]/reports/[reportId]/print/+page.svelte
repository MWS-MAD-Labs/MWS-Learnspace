<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import PrintReport from "#lib/components/iep/print/PrintReport.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPrintText, IepReportText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // A report laid out for A4: seen here as the sheet, printed or saved as a PDF from the print dialog.
  const state = new IepReportState(page.params.reportId ?? "");
  const report = $derived(state.report);

  onMount(() => {
    state.load();
  });
</script>

<svelte:head>
  <title>{IepPrintText.TITLE}</title>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.OK && report}
    <div class="bar">
      <a class="back" href={iepReportRoute(page.params.id ?? "", report.id)}>{IepPrintText.BACK}</a>
      <Button label={IepPrintText.PRINT} icon={Printer} variant={ButtonVariant.DEFAULT} onclick={() => window.print()} />
    </div>
    <div class="print-sheet">
      <PrintReport {report} />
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

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .back {
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  // On screen the sheet is the width of the paper, so what is seen is what is printed.
  .print-sheet {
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
