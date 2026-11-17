<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { MtssWizardText } from "#lib/constants/copy.ts";
  import type { MtssCaseStep } from "#lib/constants/mtss.ts";
  import { CASE_STEPS, stepIndex } from "#lib/utils/mtss.ts";

  let { current, reachable, ongo }: { current: MtssCaseStep; reachable: (step: MtssCaseStep) => boolean; ongo: (step: MtssCaseStep) => void } = $props();

  const at = $derived(stepIndex(current));
</script>

<nav aria-label={MtssWizardText.STEPS_LABEL}>
  <ol class="steps">
    {#each CASE_STEPS as entry, index (entry.value)}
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
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .button {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) 0;
    border: 0;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;

    &:disabled {
      cursor: default;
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
    border-radius: var(--radius-md);
    background: var(--color-surface);
    font-size: var(--text-sm);
  }

  .current .button {
    color: var(--color-text);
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
