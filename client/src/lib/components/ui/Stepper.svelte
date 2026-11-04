<script lang="ts" generics="T extends string">
  type Step = { id: T; label: string };

  let { label, steps, current }: { label: string; steps: readonly Step[]; current: T } = $props();

  const index = $derived(steps.findIndex((step) => step.id === current));
</script>

<ol class="stepper" aria-label={label}>
  {#each steps as step, position (step.id)}
    <li class:done={position < index} class:current={position === index} aria-current={position === index ? "step" : undefined}>
      <span class="number">{position + 1}</span>
      <span class="text">{step.label}</span>
    </li>
  {/each}
</ol>

<style lang="scss">
  .stepper {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .number {
    display: inline-grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: var(--color-surface-sunken);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .current {
    border-color: var(--color-primary);
    color: var(--color-text);
    font-weight: 600;
  }

  .current .number {
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .done .number {
    background: var(--color-success-soft);
    color: var(--color-text);
  }
</style>
