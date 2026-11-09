<script lang="ts">
  import { Check, Lock } from "@lucide/svelte";
  import { IepStepText, IepTabLabel } from "#lib/constants/copy.ts";
  import { IepStepState, type IepStep } from "#lib/utils/iep.ts";

  let { steps, current }: { steps: readonly IepStep[]; current: string } = $props();
</script>

<nav class="steps" aria-label={IepTabLabel.NAVIGATION}>
  <ol>
    {#each steps as step, index (step.key)}
      <li class="step {step.state}">
        <span class="mark" aria-hidden="true">
          {#if step.state === IepStepState.DONE}<Check size={14} />{:else if step.state === IepStepState.LOCKED}<Lock size={14} />{:else}{index + 1}{/if}
        </span>
        <span class="text">
          {#if step.state === IepStepState.LOCKED}
            <span class="label" aria-disabled="true">{step.label}</span>
            <span class="note">{step.reason ?? IepStepText.LOCKED}</span>
          {:else}
            <a class="label" href={step.href} aria-current={step.href === current ? "step" : undefined}>{step.label}</a>
            {#if step.state === IepStepState.DONE}<span class="note">{IepStepText.DONE}</span>{/if}
          {/if}
        </span>
      </li>
    {/each}
  </ol>
</nav>

<style lang="scss">
  ol {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-6);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .step {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
  }

  .mark {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border: 1px solid var(--color-border);
    border-radius: 50%;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .done .mark {
    border-color: var(--color-success, currentColor);
    color: var(--color-success, currentColor);
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .label {
    color: var(--color-text);
    font-weight: 600;
    text-decoration: none;
  }

  a.label[aria-current="step"] {
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .locked .label {
    color: var(--color-text-muted);
  }

  .note {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
