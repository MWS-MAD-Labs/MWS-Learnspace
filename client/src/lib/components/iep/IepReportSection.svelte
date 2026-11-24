<script lang="ts">
  import type { Snippet } from "svelte";
  import { Card } from "#lib/components/ui/index.ts";

  // One numbered section of a report, the same card as a section of the IEP of the semester.
  let { number, title, id, children }: { number: number; title: string; id: string; children: Snippet } = $props();
</script>

<div class="card" {id}>
  <Card>
    <section class="section" aria-labelledby="{id}-title">
      <header class="head"><h2 id="{id}-title"><span class="number">{number}</span>{title}</h2></header>
      <div class="body">{@render children()}</div>
    </section>
  </Card>
</div>

<style lang="scss">
  .card {
    scroll-margin-top: var(--space-4);
  }

  .section {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  h2 {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .number {
    margin-inline-end: var(--space-2);
    color: var(--color-primary);
    font-variant-numeric: tabular-nums;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .body :global {
    @include program-form;
  }
</style>
