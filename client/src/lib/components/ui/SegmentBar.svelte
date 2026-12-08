<script lang="ts">
  import { BadgeTone } from "#lib/constants/ui.ts";

  // A row of segments, one for each step, whose background says how far it is. A person picks one; the picked one has a heavier border.
  type Segment = { key: string; label: string; status: string; tone: BadgeTone };
  type Props = { label: string; segments: readonly Segment[]; selected: string | null; onselect: (key: string) => void };
  let { label, segments, selected, onselect }: Props = $props();
</script>

<div class="bar" role="group" aria-label={label}>
  {#each segments as segment (segment.key)}
    <button type="button" class="segment {segment.tone}" class:selected={segment.key === selected} aria-pressed={segment.key === selected} aria-label="{segment.label}: {segment.status}" title="{segment.label}: {segment.status}" onclick={() => onselect(segment.key)}>
      <span class="name">{segment.label}</span>
      <span class="status">{segment.status}</span>
    </button>
  {/each}
</div>

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
  }

  .segment {
    display: flex;
    flex: 1 1 6rem;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &.selected {
      border: 2px solid var(--color-primary);
      padding: calc(var(--space-2) - 1px) calc(var(--space-3) - 1px);
    }

    &.warning {
      background: var(--color-warning-soft);
    }

    &.info {
      background: var(--color-info-soft);
    }

    &.success {
      background: var(--color-success-soft);
    }

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
  }

  .name {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .status {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
