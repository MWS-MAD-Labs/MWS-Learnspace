<script lang="ts">
  import { Printer } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { page } from "$app/state";
  import PrintDocument from "#lib/components/iep-program/print/PrintDocument.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPrintText, IepProgramText } from "#lib/constants/copy.ts";
  import { iepProgramRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { IepProgramState } from "#lib/stores/iep-program.svelte.ts";

  // The IEP of the semester laid out for A4: seen here as the sheet, printed or saved as a PDF from the print dialog.
  const state = new IepProgramState(page.params.id!);
  const program = $derived(state.program);

  onMount(() => {
    state.load(page.url.searchParams.get("program") ?? undefined);
  });
</script>

<svelte:head>
  <title>{IepPrintText.TITLE}</title>
  {@html "<style>@page { size: A4; margin: 16mm; } @media print { body * { visibility: hidden; } .print-sheet, .print-sheet * { visibility: visible; } .print-sheet { position: absolute; left: 0; top: 0; width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; box-shadow: none !important; } }</style>"}
</svelte:head>

<section class="screen">
  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={IepProgramText.LOADING} />
  {:else if state.status !== LoadStatus.OK}
    <ErrorState title={IepProgramText.FAILED} onretry={() => state.load()} />
  {:else if !program}
    <EmptyState title={IepProgramText.EMPTY_TITLE} message={IepProgramText.EMPTY_READER} />
  {:else}
    <div class="bar">
      <a class="back" href={iepProgramRoute(page.params.id!)}>{IepPrintText.BACK}</a>
      <Button label={IepPrintText.PRINT} icon={Printer} variant={ButtonVariant.DEFAULT} onclick={() => window.print()} />
    </div>
    <div class="print-sheet">
      <PrintDocument {program} />
    </div>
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
    background: #fff;
    border: 1px solid var(--color-border-subtle);
    box-shadow: var(--shadow-xs);
  }
</style>
