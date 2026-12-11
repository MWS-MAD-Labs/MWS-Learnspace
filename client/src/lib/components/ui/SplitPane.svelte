<script lang="ts">
  import type { Snippet } from "svelte";

  // The work on the left and a 320px panel on the right that follows the scroll. Below desktop the panel stacks under the work, or above it with panelFirst.
  type Props = { panel?: Snippet; panelLabel?: string; panelFirst?: boolean; children: Snippet };

  let { panel, panelLabel, panelFirst = false, children }: Props = $props();
</script>

<div class="split-pane" class:with-panel={panel !== undefined} class:panel-first={panelFirst}>
  <div class="main">{@render children()}</div>
  {#if panel}<aside class="panel" aria-label={panelLabel}>{@render panel()}</aside>{/if}
</div>

<style lang="scss">
  .split-pane {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);

    &.with-panel {
      @include desktop-up {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 20rem;
        align-items: start;

        > .panel {
          position: sticky;
          top: var(--space-4);
        }
      }
    }

    &.panel-first > .panel {
      @include below-desktop {
        order: -1;
      }
    }
  }

  .main,
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }
</style>
