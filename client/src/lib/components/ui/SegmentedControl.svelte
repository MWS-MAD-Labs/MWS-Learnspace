<script lang="ts" generics="T extends string">
  import { ShellText } from "#lib/constants/copy.ts";
  // A disabled segment stays visible but cannot be chosen.
  type Option = { value: T; label: string; disabled?: boolean; dot?: boolean };

  type Props = {
    id: string;
    legend: string;
    options: readonly Option[];
    value?: T;
    onchange?: (value: T) => void;
    hideLegend?: boolean;
    // What is wrong with the choice, under it.
    error?: string;
    required?: boolean;
  };

  let { id, legend, options, value, onchange, hideLegend = true, error, required = false }: Props = $props();

  // The radios show the value given, not the last click: a choice the parent does not take (a cancelled confirmation) springs back.
  let group: HTMLFieldSetElement | undefined = $state();
  const pick = (chosen: T) => {
    onchange?.(chosen);
    for (const input of group?.querySelectorAll<HTMLInputElement>("input[type=radio]") ?? []) input.checked = input.value === value;
  };
</script>

<fieldset class="control" bind:this={group} aria-describedby={error ? `${id}-error` : undefined}>
  <legend class="legend" class:hidden={hideLegend} class:required>{legend}</legend>
  <div class="segments">
    {#each options as option (option.value)}
      <label class="segment" for="{id}-{option.value}">
        <input
          id="{id}-{option.value}"
          type="radio"
          name={id}
          value={option.value}
          checked={value === option.value}
          disabled={option.disabled}
          onchange={() => pick(option.value)}
        />
        <span class="text">{option.label}</span>
        {#if option.dot}<span class="dot" role="img" aria-label={ShellText.NEEDS_ATTENTION}></span>{/if}
      </label>
    {/each}
  </div>
  {#if error}<p class="error" id="{id}-error" role="alert">{error}</p>{/if}
</fieldset>

<style lang="scss">
  .control {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .legend {
    margin-bottom: var(--space-2);
    padding: 0;
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;

    &.hidden {
      @include visually-hidden;
    }
  }

  .segments {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: var(--radius-md);
    background: var(--color-accent);
  }

  .segment {
    position: relative;
    display: inline-flex;
    cursor: pointer;
  }

  input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }

  .text {
    display: inline-flex;
    align-items: center;
    min-height: 1.75rem;
    padding: 0 var(--space-3);
    border-radius: var(--radius-sm);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
    white-space: nowrap;
    @include transition(background-color, color);
  }

  .dot {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: var(--color-danger);
  }

  input:disabled + .text {
    cursor: not-allowed;
    opacity: 0.5;
  }

  input:disabled {
    cursor: not-allowed;
  }

  .required::after {
    content: " *";
    color: var(--color-danger);
  }

  .error {
    margin: var(--space-1) 0 0;
    color: var(--color-danger);
    font-size: var(--text-xs);
  }

  input:checked + .text {
    background: var(--color-surface-card);
    color: var(--color-text);
    box-shadow: var(--shadow-xs);
  }

  input:focus-visible + .text {
    @include focus-ring;
  }
</style>
