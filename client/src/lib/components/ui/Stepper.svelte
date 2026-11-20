<script lang="ts" generics="T extends string">
  import { Check } from "@lucide/svelte";

  type Step = { value: T; label: string };

  // The steps of a form taken in order. A step that is behind the current one can be gone back to; one ahead only when it is
  // reachable, which the form decides.
  let { label, steps, current, reachable, ongo }: { label: string; steps: readonly Step[]; current: T; reachable: (step: T) => boolean; ongo: (step: T) => void } = $props();

  const at = $derived(steps.findIndex((entry) => entry.value === current));
</script>

<nav aria-label={label}>
  <ol class="steps">
    {#each steps as entry, index (entry.value)}
      {@const done = index < at}
      <li class="step" class:done class:current={index === at}>
        <button type="button" class="button" aria-current={index === at ? "step" : undefined} disabled={index !== at && !reachable(entry.value)} onclick={() => ongo(entry.value)}>
          <span class="mark" aria-hidden="true">
            {#if done}<Check size={14} />{:else}{index + 1}{/if}
          </span>
          <span class="label">{entry.label}</span>
        </button>
      </li>
    {/each}
  </ol>
</nav>

<style lang="scss">
  .steps {
    display: flex;
    align-items: center;
    margin: 0;
    padding: var(--space-1) 0;
    overflow-x: auto;
    list-style: none;
  }

  .step + .step::before {
    display: inline-block;
    width: var(--space-6);
    height: 1px;
    margin-right: var(--space-2);
    background: var(--color-border);
    vertical-align: middle;
    content: "";
  }

  .step {
    display: flex;
    flex-shrink: 0;
    align-items: center;
  }

  .button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    white-space: nowrap;
    cursor: pointer;

    &:disabled {
      cursor: default;
    }

    &:not(:disabled):hover {
      background: var(--color-surface-sunken);
    }

    &:focus-visible {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }
  }

  .mark {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    background: var(--color-surface);
    font-size: var(--text-xs);
  }

  .current .button {
    color: var(--color-primary);
    font-weight: 600;
  }

  .current .mark {
    border-color: var(--color-primary);
    background: var(--color-primary);
    color: var(--color-text-inverse);
  }

  .done .button {
    color: var(--color-text);
  }

  .done .mark {
    border-color: var(--color-success);
    color: var(--color-success);
  }
</style>
