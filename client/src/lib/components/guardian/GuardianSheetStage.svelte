<script lang="ts">
  import type { Snippet } from "svelte";

  // A sheet of A4 on a tinted desk, so it is more than a bare page. Printed, only the sheet is left (PRINT_SHEET_STYLE). The same desk for every
  // report a guardian reads.
  let { children }: { children: Snippet } = $props();
</script>

<div class="stage">
  <div class="print-sheet">{@render children()}</div>
</div>

<style lang="scss">
  .stage {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--color-primary-soft);
  }

  .print-sheet {
    box-sizing: border-box;
    width: 210mm;
    max-width: 100%;
    margin: 0 auto;
    padding: 16mm;
    background: var(--color-surface-card);
    box-shadow: var(--shadow-sm, 0 1px 4px rgb(0 0 0 / 15%));

    @media (max-width: 40rem) {
      padding: var(--space-4);
    }
  }
</style>
