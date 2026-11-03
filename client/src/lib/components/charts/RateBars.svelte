<script lang="ts">
  import type { ClassCoverage } from "#lib/utils/recap-chart.ts";

  // Ranked bars on one 0 to 100 scale, so the length of a bar is its percentage (here, how much of the
  // attendance a class has recorded). The value sits at the tip.
  let { rows }: { rows: readonly ClassCoverage[] } = $props();
</script>

<ul class="bars">
  {#each rows as row (row.id)}
    <li title="{row.name}: {row.coverage}%">
      <span class="name">{row.name}</span>
      <span class="track"><span class="bar" style="width: {row.coverage}%"></span></span>
      <span class="value">{row.coverage}%</span>
    </li>
  {/each}
</ul>

<style lang="scss">
  .bars {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: minmax(6rem, 10rem) minmax(0, 1fr) 3.5rem;
    align-items: center;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .name {
    overflow: hidden;
    color: var(--color-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  // The axis line is the left edge; the bar grows from it.
  .track {
    display: block;
    border-left: 1px solid var(--color-border);
    height: 1rem;
  }

  .bar {
    display: block;
    height: 100%;
    border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    background: var(--color-primary);
  }

  .value {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
