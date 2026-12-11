<script lang="ts">
  import type { Snippet } from "svelte";

  // The column of a page: its header, then its sections, 24px apart.
  let { children }: { children: Snippet } = $props();
</script>

<section class="page">{@render children()}</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    min-width: 0;
  }
</style>
