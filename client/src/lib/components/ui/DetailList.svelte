<script lang="ts">
  import type { Snippet } from "svelte";

  let { label, children }: { label?: string; children: Snippet } = $props();
</script>

<dl class="detail-list" aria-label={label}>{@render children()}</dl>

<style lang="scss">
  .detail-list {
    display: grid;
    gap: var(--space-2);
    margin: 0;
  }
</style>
