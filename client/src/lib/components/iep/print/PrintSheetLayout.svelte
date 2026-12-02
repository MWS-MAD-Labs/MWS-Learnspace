<script lang="ts">
  import type { Snippet } from "svelte";

  // The page of a sheet for print: the sheet in the middle and the cards beside it. Where the width does not hold both cards, the facts go under
  // the actions on the right; on a narrow screen the cards go above the sheet.
  // `plain` leaves the sheet bare, the width of its place, for a sheet that has its own ground, such as the one the guardians read.
  let { facts, sheet, side, plain = false }: { facts: Snippet; sheet: Snippet; side: Snippet; plain?: boolean } = $props();
</script>

<div class="layout">
  <div class="facts">{@render facts()}</div>
  <div class="print-sheet" class:plain>{@render sheet()}</div>
  <div class="side">{@render side()}</div>
</div>

<style lang="scss">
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
  }

  .side {
    grid-area: side;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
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

  .print-sheet.plain {
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    box-shadow: none;
  }
</style>
