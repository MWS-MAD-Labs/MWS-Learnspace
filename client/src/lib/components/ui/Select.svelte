<script lang="ts" generics="T extends string">
  import { Check, ChevronDown } from "@lucide/svelte";
  import { SelectText } from "#lib/constants/copy.ts";
  import { optionLabel, type SelectOption } from "#lib/utils/select.ts";
  import { SelectState } from "#lib/utils/select-state.svelte.ts";
  import { floating } from "#lib/utils/floating.ts";

  type Props = {
    id: string;
    label: string;
    options: SelectOption<T>[];
    value?: T;
    placeholder?: string;
    disabled?: boolean;
    error?: string;
    // Keeps the label for screen readers only, for a select inside a table row.
    hideLabel?: boolean;
    // A muted word before the value in the button ("Show Active"), for a select whose label is hidden.
    prefix?: string;
    // Marks the label with a star.
    required?: boolean;
    onchange?: (value: T) => void;
  };

  let {
    id,
    label,
    options,
    value = $bindable(),
    placeholder = SelectText.PLACEHOLDER,
    disabled = false,
    error,
    hideLabel = false,
    prefix,
    required = false,
    onchange,
  }: Props = $props();

  let root = $state<HTMLElement>();
  let trigger = $state<HTMLButtonElement>();

  const select = new SelectState<T>({
    options: () => options,
    value: () => value,
    onChoose: (next) => {
      value = next;
      onchange?.(next);
    },
  });

  const selectedLabel = $derived(optionLabel(options, value));
  const selected = $derived(options.find((option) => option.value === value));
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
    <span class="value" class:placeholder={!selectedLabel}>
      {#if prefix}<span class="prefix" aria-hidden="true">{prefix}</span>{/if}
      {#if selected?.tone}<span class="dot {selected.tone}" title={selected.hint} role="img" aria-label={selected.hint}></span>{/if}{selectedLabel ?? placeholder}
    </span>
    <ChevronDown size={16} aria-hidden="true" />
  </button>

  {#if select.open}
    <ul use:floating={{ trigger: () => trigger, minWidth: true }} class="listbox" id="{id}-listbox" role="listbox" aria-labelledby="{id}-label">
      {#each options as option, index (option.value)}
        <li
          role="option"
          class="option"
          class:active={index === select.activeIndex}
          aria-selected={option.value === value}
          aria-label={option.detail ? `${option.label}: ${option.detail}` : undefined}
          onclick={() => select.choose(index)}
          onkeydown={(event) => select.onKeydown(event)}
        >
          <span class="text">{#if option.tone}<span class="dot {option.tone}" title={option.hint} role="img" aria-label={option.hint}></span>{/if}{#if option.detail}<span class="stack"><span>{option.label}</span><span class="detail">{option.detail}</span></span>{:else}{option.label}{/if}</span>
          {#if option.value === value}
            <Check size={16} aria-hidden="true" />
          {/if}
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

  .prefix {
    margin-right: var(--space-1);
    color: var(--color-text-muted);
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
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
    white-space: nowrap;
    cursor: pointer;

    &.active {
      background: var(--color-accent);
    }

    &[aria-selected="true"] {
      font-weight: 500;
    }
  }

  .dot {
    display: inline-block;
    width: 0.625rem;
    height: 0.625rem;
    margin-right: var(--space-2);
    border-radius: 50%;
    background: var(--color-border);

    &.success {
      background: var(--color-success);
    }

    &.info {
      background: var(--color-info);
    }

    &.warning {
      background: var(--color-warning);
    }

    &.danger {
      background: var(--color-danger);
    }
  }

  .text {
    display: inline-flex;
    align-items: center;
  }

  // A long detail (six level names) wraps under the label instead of widening the list.
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    max-width: 16rem;
  }

  .detail {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
    line-height: 1.4;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .error {
    color: var(--color-danger);
    font-size: var(--text-xs);
  }
</style>
