<script lang="ts" generics="T extends string">
  // A disabled option stays visible but cannot be chosen. A detail is a grey line under the label.
  type Option = { value: T; label: string; detail?: string; disabled?: boolean };

  type Props = {
    id: string;
    legend: string;
    options: readonly Option[];
    value?: T;
    disabled?: boolean;
    // The options one under the other.
    stacked?: boolean;
    // Shows the legend as a heading. Stacked groups show it unless told not to, for a group that a heading above already names.
    showLegend?: boolean;
    // Marks the legend with a star.
    required?: boolean;
    onchange?: (value: T) => void;
  };

  let { id, legend, options, value, disabled = false, stacked = false, showLegend = stacked, required = false, onchange }: Props = $props();
</script>

<fieldset class="group" {disabled}>
  <legend class="legend" class:shown={showLegend} class:required>{legend}</legend>
  <div class="options" class:stacked>
    {#each options as option (option.value)}
      <label class="option" for="{id}-{option.value}">
        <input
          id="{id}-{option.value}"
          type="radio"
          name={id}
          value={option.value}
          checked={value === option.value}
          disabled={option.disabled}
          onchange={() => onchange?.(option.value)}
        />
        <span class="dot" aria-hidden="true"></span>
        <span class="text" title={option.detail}>{option.label}{#if option.detail}<span class="detail">{option.detail}</span>{/if}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style lang="scss">
  .group {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .legend {
    @include visually-hidden;

    &.shown {
      position: static;
      width: auto;
      height: auto;
      margin-bottom: var(--space-2);
      padding: 0;
      overflow: visible;
      clip-path: none;
      font-weight: 600;
    }

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
  }

  .options.stacked {
    flex-direction: column;
    flex-wrap: nowrap;
    gap: var(--space-2);
  }

  .stacked .option {
    align-items: flex-start;
  }

  .stacked .dot {
    margin-top: 0.125rem;
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  // A long detail shows its first lines only; the whole of it is the tooltip of the option.
  .detail {
    display: -webkit-box;
    overflow: hidden;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    white-space: pre-line;
  }

  .option {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    cursor: pointer;
    font-size: var(--text-sm);
  }

  input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }

  .dot {
    display: grid;
    flex-shrink: 0;
    width: 1rem;
    height: 1rem;
    place-items: center;
    border: 1px solid var(--color-border-strong);
    border-radius: 50%;
    background: var(--color-surface-card);
  }

  .option:has(input:disabled) {
    color: var(--color-disabled-text);
    cursor: not-allowed;
  }

  input:checked + .dot {
    border-color: var(--color-primary);
  }

  input:checked + .dot::after {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--color-primary);
    content: "";
  }

  input:focus-visible + .dot {
    @include focus-ring;
  }

  .group:disabled {
    .option {
      cursor: default;
    }

    .dot {
      border-color: var(--color-border-subtle);
      background: var(--color-disabled);
    }

    input:checked + .dot::after {
      background: var(--color-disabled-text);
    }
  }
</style>
