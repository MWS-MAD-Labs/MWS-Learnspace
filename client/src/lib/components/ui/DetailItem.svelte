<script lang="ts">
  import type { Snippet } from "svelte";

  let { label, children }: { label: string; children: Snippet } = $props();
</script>

<div class="detail-item">
  <dt>{label}</dt>
  <dd>{@render children()}</dd>
</div>

<style lang="scss">
  .detail-item {
    display: grid;
    grid-template-columns: 8rem minmax(0, 1fr);
    align-items: baseline;
    gap: var(--space-3);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
      gap: var(--space-1);
    }
  }

  dt {
    color: var(--color-text-muted);
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
</style>
