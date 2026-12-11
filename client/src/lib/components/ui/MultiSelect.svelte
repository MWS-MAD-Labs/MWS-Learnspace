<script lang="ts" generics="T extends string">
  import { Check, ChevronDown } from "@lucide/svelte";
  import { MultiSelectText } from "#lib/constants/copy.ts";
  import { floating } from "#lib/utils/floating.ts";
  import { MultiSelectState, multiSummary } from "#lib/utils/multi-select-state.svelte.ts";
  import type { SelectOption } from "#lib/utils/select.ts";

  type Props = {
    id: string;
    label: string;
    options: SelectOption<T>[];
    values?: readonly T[];
    // Shown while nothing is picked, and after the count when several are ("2 Teachers").
    placeholder?: string;
    manyLabel?: string;
    max?: number;
    disabled?: boolean;
    // Keeps the label for screen readers only, for a select inside a table row.
    hideLabel?: boolean;
    // Marks the label with a star.
    required?: boolean;
    error?: string;
    onchange?: (values: T[]) => void;
  };

  let {
    id,
    label,
    hideLabel = false,
    options,
    values = [],
    placeholder = MultiSelectText.PLACEHOLDER,
    manyLabel = MultiSelectText.MANY,
    max = Number.POSITIVE_INFINITY,
    disabled = false,
    required = false,
    error,
    onchange,
  }: Props = $props();

  let root = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();

  const select = new MultiSelectState<T>({
    options: () => options,
    values: () => values,
    max: () => max,
    onChange: (next) => onchange?.(next),
  });

  const summary = $derived(multiSummary(options, values, placeholder, manyLabel));
</script>

<svelte:window onclick={(event) => select.onWindowClick(event, root)} />

<div class="field" bind:this={root}>
  <span class="label" class:hidden={hideLabel} class:required id="{id}-label">{label}</span>
  <button
    bind:this={trigger}
    {id}
    type="button"
    class="trigger"
    class:invalid={error}
    {disabled}
    aria-haspopup="listbox"
    aria-expanded={select.open}
    aria-labelledby="{id}-label {id}"
    aria-controls="{id}-listbox"
    onclick={() => select.toggle()}
    onkeydown={(event) => select.onKeydown(event)}
  >
    <span class="value" class:placeholder={values.length === 0}>{summary}</span>
    <ChevronDown size={16} aria-hidden="true" />
  </button>

  {#if select.open}
    <ul use:floating={{ trigger: () => trigger, minWidth: true }} class="listbox" id="{id}-listbox" role="listbox" aria-multiselectable="true" aria-labelledby="{id}-label">
      {#each options as option, index (option.value)}
        <li
          role="option"
          class="option"
          class:active={index === select.activeIndex}
          class:locked={select.isLocked(option.value)}
          aria-selected={select.isChecked(option.value)}
          aria-disabled={select.isLocked(option.value)}
          onclick={() => select.choose(index)}
          onkeydown={(event) => select.onKeydown(event)}
        >
          <span class="box" aria-hidden="true">
            {#if select.isChecked(option.value)}<Check size={12} />{/if}
          </span>
          <span class="option-label">{option.label}</span>
          {#if option.hint}<span class="hint">{option.hint}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if error}
    <span class="error">{error}</span>
  {/if}
</div>

<style lang="scss">
  .field {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .label {
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;

    &.hidden {
      @include visually-hidden;
    }

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  .trigger {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-width: 11rem;
    max-width: 100%;
    min-height: var(--control-height);
    padding: 0 var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    font-size: var(--text-sm);
    text-align: left;
    box-shadow: var(--shadow-xs);
    cursor: pointer;
    @include transition(border-color, box-shadow);

    &:focus-visible {
      @include field-focus;
    }

    &:disabled {
      background: var(--color-disabled);
      color: var(--color-disabled-text);
      cursor: not-allowed;
      box-shadow: none;
    }

    &.invalid {
      border-color: var(--color-danger);
    }
  }

  .value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .placeholder {
    color: var(--color-text-placeholder);
  }

  .listbox {
    z-index: 20;
    margin: 0;
    padding: var(--space-1);
    overflow-y: auto;
    list-style: none;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md);
  }

  .option {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
    white-space: nowrap;
    cursor: pointer;

    &.active {
      background: var(--color-accent);
    }

    &.locked {
      color: var(--color-disabled-text);
      cursor: not-allowed;
    }
  }

  .option-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .hint {
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .box {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 1rem;
    height: 1rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface-card);
    color: var(--color-primary);
  }

  .error {
    color: var(--color-danger);
    font-size: var(--text-xs);
  }
</style>
