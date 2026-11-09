<script lang="ts" generics="T extends string">
  // A disabled option stays visible but cannot be chosen.
  type Option = { value: T; label: string; disabled?: boolean };

  type Props = {
    id: string;
    legend: string;
    options: readonly Option[];
    value?: T;
    disabled?: boolean;
    onchange?: (value: T) => void;
  };

  let { id, legend, options, value, disabled = false, onchange }: Props = $props();
</script>

<fieldset class="group" {disabled}>
  <legend class="legend">{legend}</legend>
  <div class="options">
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
        <span class="text">{option.label}</span>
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
  }

  .options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-4);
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
