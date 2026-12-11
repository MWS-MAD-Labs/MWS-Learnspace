<script lang="ts">
  import type { Snippet } from "svelte";

  // For long items such as IEP goals: a 360px list of ListDetailItem on the left, the chosen item in full on the right. Below desktop the detail follows the list.
  let { label, list, children }: { label: string; list: Snippet; children: Snippet } = $props();
</script>

<div class="list-detail">
  <ul class="list" aria-label={label}>{@render list()}</ul>
  <div class="detail">{@render children()}</div>
</div>

<style lang="scss">
  .list-detail {
    display: grid;
    grid-template-columns: 22.5rem minmax(0, 1fr);
    align-items: start;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: var(--space-2);
    border-right: 1px solid var(--color-border-subtle);
    list-style: none;

    @include below-desktop {
      border-right: 0;
      border-bottom: 1px solid var(--color-border-subtle);
    }
  }

  .detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
    padding: var(--space-5);
  }
</style>
