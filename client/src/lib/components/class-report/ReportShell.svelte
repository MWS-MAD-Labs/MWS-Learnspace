<script lang="ts">
  import type { Snippet } from "svelte";

  // The page of a report of a class and, beside it, a card of the months or of the students and the sections; above it on a narrow screen.
  // The same place the IEP gives its weeks and its months.
  let { side, children }: { side?: Snippet; children: Snippet } = $props();
</script>

<div class="body" class:with-panel={side !== undefined}>
  <div class="content">{@render children()}</div>
  {#if side}<div class="side">{@render side()}</div>{/if}
</div>

<style lang="scss">
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);

    &.with-panel {
      @include desktop-up {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 12rem;
        align-items: start;

        > .side {
          position: sticky;
          top: var(--space-4);
        }
      }

      @include below-desktop {
        > .side {
          order: -1;
        }
      }
    }
  }

  .side {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .content {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }
</style>
