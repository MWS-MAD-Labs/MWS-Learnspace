<script lang="ts">
  import { scoreSegments } from "#lib/utils/iep-report.ts";

  // A score as filled segments, with the figure beside it. The label is what a screen reader hears.
  type Props = { value: number; max: number; label: string; text: string; compact?: boolean };

  let { value, max, label, text, compact = false }: Props = $props();

  const segments = $derived(scoreSegments(value, max));
</script>

<span class="meter" class:compact class:full={value >= max} role="img" aria-label={label}>
  <span class="segments" aria-hidden="true">
    {#each segments as filled, index (index)}
      <span class="segment" class:filled></span>
    {/each}
  </span>
  <span class="text" aria-hidden="true">{text}</span>
</span>

<style lang="scss">
  .meter {
    display: inline-flex;
    align-items: center;
    gap: var(--space-3);
  }

  .segments {
    display: inline-flex;
    gap: var(--space-1);
  }

  .segment {
    width: 1.75rem;
    height: 0.5rem;
    border-radius: var(--radius-sm, 0.25rem);
    background: var(--color-border);
  }

  .segment.filled {
    background: var(--color-primary);
  }

  .full .segment.filled {
    background: var(--color-secondary);
  }

  .text {
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .compact .segment {
    width: 1rem;
    height: 0.375rem;
  }

  .compact .text {
    font-size: var(--text-xs);
  }
</style>
