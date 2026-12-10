<script lang="ts">
  import type { StepState } from "#lib/constants/ui.ts";

  export type Step = { key: string; label: string; meta?: string; state: StepState };

  // A short list of the steps of a process, each with a dot: filled when done, burgundy for the one now, a ring for those ahead.
  let { steps, label }: { steps: readonly Step[]; label: string } = $props();
</script>

<ol class="step-list" aria-label={label}>
  {#each steps as step (step.key)}
    <li class={step.state} aria-current={step.state === "current" ? "step" : undefined}>
      <span class="dot" aria-hidden="true"></span>
      <span class="text">
        <span class="label">{step.label}</span>
        {#if step.meta}<span class="meta">{step.meta}</span>{/if}
      </span>
    </li>
  {/each}
</ol>

<style lang="scss">
  .step-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    gap: var(--space-3);
  }

  .dot {
    flex: none;
    box-sizing: border-box;
    width: 0.5rem;
    height: 0.5rem;
    margin-top: 0.375rem;
    border-radius: 50%;
    border: 1.5px solid var(--color-border-strong);
  }

  .done .dot {
    border: 0;
    background: var(--color-success);
  }

  .current .dot {
    border: 0;
    background: var(--color-primary);
  }

  .text {
    display: flex;
    flex-direction: column;
    line-height: 1.4;
  }

  .current .label {
    font-weight: 600;
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
</style>
