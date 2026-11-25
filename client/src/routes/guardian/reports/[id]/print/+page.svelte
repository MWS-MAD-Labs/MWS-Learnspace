<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import PrintGuardianReport from "#lib/components/guardian/PrintGuardianReport.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { GuardianPrintText, GuardianText } from "#lib/constants/copy.ts";
  import { guardianReportRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { GuardianReportState } from "#lib/stores/guardian-report.svelte.ts";
  import { PRINT_SHEET_STYLE } from "#lib/utils/print-style.ts";

  // The report as a sheet for A4, to print or save as a PDF from the print dialog of the browser. Only what the guardian could read already.
  const state = new GuardianReportState(page.params.id ?? "");
  const id = page.params.id ?? "";

  onMount(() => {
    void state.load();
  });
</script>

<svelte:head>
  <title>{GuardianPrintText.TITLE}</title>
  {@html PRINT_SHEET_STYLE}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.OK && state.report}
    <div class="bar">
      <Button label={GuardianPrintText.BACK} variant={ButtonVariant.OUTLINE} onclick={() => goto(guardianReportRoute(id))} />
      <Button label={GuardianPrintText.PRINT} icon={Printer} variant={ButtonVariant.DEFAULT} onclick={() => window.print()} />
    </div>
    <div class="print-sheet">
      <PrintGuardianReport report={state.report} />
    </div>
  {:else if state.status === LoadStatus.NOT_FOUND || state.status === LoadStatus.FORBIDDEN}
    <EmptyState title={GuardianText.NOT_FOUND_TITLE} message={GuardianText.NOT_FOUND_MESSAGE} />
  {:else if state.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={GuardianText.LOAD_FAILED_TITLE} message={GuardianText.LOAD_FAILED_MESSAGE} onretry={() => state.load()} />
  {:else}
    <InlineLoader label={GuardianText.CHECKING} />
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
    justify-content: flex-end;
    gap: var(--space-2);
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
