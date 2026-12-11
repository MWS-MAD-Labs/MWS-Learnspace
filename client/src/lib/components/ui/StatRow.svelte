<script lang="ts">
  // change says what the figure compares to, like "+1.2 pts vs last week".
  type Stat = { label: string; value: string; change?: string };

  let { stats, label }: { stats: readonly Stat[]; label?: string } = $props();
</script>

<dl class="stat-row" aria-label={label}>
  {#each stats as stat (stat.label)}
    <div class="stat">
      <dt>{stat.label}</dt>
      <dd class="value">{stat.value}</dd>
      {#if stat.change}<dd class="change">{stat.change}</dd>{/if}
    </div>
  {/each}
</dl>

<style lang="scss">
  .stat-row {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-4);
    margin: 0;

    @include mobile {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .stat {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    min-width: 0;
    padding: var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }

  .value {
    font-size: 1.75rem;
    font-weight: 500;
    line-height: 1.2;
  }

  .change {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
