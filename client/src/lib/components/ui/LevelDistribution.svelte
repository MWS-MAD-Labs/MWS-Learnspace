<script lang="ts">
  import ListPopover from "./ListPopover.svelte";
  import { distributionLabel, levelSegments, type DistributionLevel } from "#lib/utils/level-distribution.ts";

  // One stacked bar per objective or subject; each count under it opens a ListPopover with the students at that level.
  let { id, levels }: { id: string; levels: readonly DistributionLevel[] } = $props();

  const segments = $derived(levelSegments(levels));
</script>

<div class="level-distribution">
  <span class="bar" role="img" aria-label={distributionLabel(segments)}>
    {#each segments.filter((segment) => segment.count > 0) as segment (segment.key)}
      <span class="segment {segment.tone}" style:width="{segment.share}%"></span>
    {/each}
  </span>
  <span class="counts">
    {#each segments as segment (segment.key)}
      {#if segment.count > 0}
        <ListPopover id="{id}-{segment.key}" label={segment.text} dialogLabel={segment.label} groups={[{ items: segment.students }]} />
      {:else}
        <span class="zero">{segment.text}</span>
      {/if}
    {/each}
  </span>
</div>

<style lang="scss">
  .level-distribution {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .bar {
    display: flex;
    gap: 2px;
    height: 0.75rem;
  }

  .segment {
    min-width: 0.25rem;

    &:first-child {
      border-radius: var(--radius-sm) 0 0 var(--radius-sm);
    }

    &:last-child {
      border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
    }

    &:only-child {
      border-radius: var(--radius-sm);
    }
  }

  .low {
    background: var(--color-level-low);
  }

  .mid {
    background: var(--color-text-placeholder);
  }

  .high {
    background: var(--color-primary);
  }

  .none {
    border: 1px dashed var(--color-border);
  }

  .counts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1) var(--space-3);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .zero {
    color: var(--color-text-muted);
  }
</style>
