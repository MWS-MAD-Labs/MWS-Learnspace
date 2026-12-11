<script lang="ts">
  import type { Snippet } from "svelte";
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";

  // text is the period shown between the arrows; children replaces it, such as a date input.
  type Props = {
    text?: string;
    title?: string;
    previousLabel: string;
    nextLabel: string;
    canPrevious?: boolean;
    canNext?: boolean;
    onprevious: () => void;
    onnext: () => void;
    children?: Snippet;
  };

  let { text, title, previousLabel, nextLabel, canPrevious = true, canNext = true, onprevious, onnext, children }: Props = $props();
</script>

<div class="stepper">
  <button type="button" class="arrow" aria-label={previousLabel} title={previousLabel} disabled={!canPrevious} onclick={onprevious}>
    <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
  </button>
  <div class="period" {title} aria-live="polite">
    {#if children}{@render children()}{:else}{text}{/if}
  </div>
  <button type="button" class="arrow" aria-label={nextLabel} title={nextLabel} disabled={!canNext} onclick={onnext}>
    <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
  </button>
</div>

<style lang="scss">
  .stepper {
    display: inline-flex;
    align-items: stretch;
    align-self: flex-start;
    height: var(--control-height);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-xs);
  }

  .arrow {
    display: grid;
    place-items: center;
    width: var(--control-height);
    padding: 0;
    border: 0;
    background: none;
    color: var(--color-text);
    cursor: pointer;
    @include transition(background-color);

    &:hover:not(:disabled) {
      background: var(--color-surface-sunken);
    }

    &:disabled {
      color: var(--color-text-placeholder);
      cursor: not-allowed;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .period {
    display: flex;
    align-items: center;
    padding: 0 var(--space-3);
    border-inline: 1px solid var(--color-border-subtle);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;

    // A date input inside sits flush in the stepper.
    :global(.field) {
      gap: 0;
    }

    :global(input) {
      min-height: 0;
      height: 100%;
      padding: 0;
      border: 0;
      background: none;
      box-shadow: none;
    }
  }
</style>
