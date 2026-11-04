<script lang="ts">
  type Tile = { label: string; value: string };

  let { tiles }: { tiles: readonly Tile[] } = $props();
</script>

<dl class="kpis">
  {#each tiles as tile (tile.label)}
    <div class="tile">
      <dt>{tile.label}</dt>
      <dd>{tile.value}</dd>
    </div>
  {/each}
</dl>

<style lang="scss">
  .kpis {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    @include mobile {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .tile {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    font-family: var(--font-heading);
    font-size: var(--text-2xl);
    font-weight: 600;
  }
</style>
