<script lang="ts">
  import type { Snippet } from "svelte";

  // A report in the page, the whole width of it, on the rainbow of the school in a panel; what is inside is set in `.leaf` boxes by the sheet.
  let { note, children }: { note?: string; children: Snippet } = $props();
</script>

<article class="screen">
  <div class="ground" aria-hidden="true"></div>
  <div class="panel">
    {@render children()}
    {#if note}<p class="note">{note}</p>{/if}
  </div>
</article>

<style lang="scss">
  .screen {
    position: relative;
    box-sizing: border-box;
    width: 100%;
    max-width: 72rem;
    margin: 0 auto;
    overflow: hidden;
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    background: var(--sheet-panel);
  }

  .ground {
    position: absolute;
    inset: 0;
    background: linear-gradient(105deg, var(--sheet-purple) 0 14.28%, var(--sheet-indigo) 0 28.56%, var(--sheet-blue) 0 42.84%, var(--sheet-green) 0 57.12%, var(--sheet-yellow) 0 71.4%, var(--sheet-orange) 0 85.68%, var(--sheet-red) 0);
  }

  .panel {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    margin: var(--space-4);
    padding: var(--space-5);
    border: 1.5px solid var(--sheet-panel-line);
    border-radius: var(--radius-lg);
    background: var(--sheet-panel);

    :global(.leaf) {
      padding: var(--space-5);
      border: 1.5px solid var(--color-primary);
      border-radius: var(--radius-md);
      background: var(--color-surface);
    }
  }

  .note {
    margin: 0;
    color: var(--sheet-note);
    font-size: var(--text-sm);
    text-align: center;
  }
</style>
