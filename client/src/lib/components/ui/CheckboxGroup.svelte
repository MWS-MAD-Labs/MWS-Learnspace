<script lang="ts" generics="T extends string">
  type Option = { value: T; label: string };

  type Props = {
    id: string;
    legend: string;
    options: readonly Option[];
    values?: readonly T[];
    error?: string;
    // Marks the legend with a star.
    required?: boolean;
    onchange?: (values: T[]) => void;
  };

  let { id, legend, options, values = [], error, required = false, onchange }: Props = $props();

  // The picked values in the order of the options, so the list never depends on the order of the clicks.
  const toggle = (value: T, checked: boolean) =>
    onchange?.(options.map((option) => option.value).filter((item) => (item === value ? checked : values.includes(item))));
</script>

<fieldset class="group" aria-describedby={error ? `${id}-error` : undefined}>
  <legend class="legend" class:required>{legend}</legend>
  <div class="chips">
    {#each options as option (option.value)}
      <label class="chip" for="{id}-{option.value}">
        <input
          id="{id}-{option.value}"
          type="checkbox"
          value={option.value}
          checked={values.includes(option.value)}
          onchange={(event) => toggle(option.value, event.currentTarget.checked)}
        />
        <span class="text">{option.label}</span>
      </label>
    {/each}
  </div>
  {#if error}<p class="error" id="{id}-error">{error}</p>{/if}
</fieldset>

<style lang="scss">
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .legend {
    padding: 0;
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .chip {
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
    min-height: 2rem;
    padding: 0 var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
    @include transition(background-color, border-color, color);
  }

  input:checked + .text {
    border-color: var(--color-primary);
    background: var(--color-primary-soft);
    color: var(--color-primary);
  }

  input:focus-visible + .text {
    @include focus-ring;
  }

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-xs);
  }
</style>
