<script lang="ts">
  import type { Snippet } from "svelte";

  // One part of the Overview of a class, with a heading of its own so the parts are told apart. With only one part the heading is left out.
  let { id, title, children, titled = true }: { id: string; title: string; children: Snippet; titled?: boolean } = $props();
</script>

<section class="group" aria-labelledby={titled ? `${id}-title` : undefined}>
  {#if titled}<h2 id="{id}-title">{title}</h2>{/if}
  {@render children()}
</section>

<style lang="scss">
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-border-subtle);
    font-size: var(--text-lg);
    font-weight: 700;
  }
</style>
