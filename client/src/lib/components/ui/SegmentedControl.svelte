<script lang="ts" generics="T extends string">
  type Option = { value: T; label: string };

  type Props = {
    id: string;
    legend: string;
    options: readonly Option[];
    value?: T;
    onchange?: (value: T) => void;
    hideLegend?: boolean;
  };

  let { id, legend, options, value, onchange, hideLegend = true }: Props = $props();
</script>

<fieldset class="control">
  <legend class="legend" class:hidden={hideLegend}>{legend}</legend>
  <div class="segments">
    {#each options as option (option.value)}
      <label class="segment" for="{id}-{option.value}">
        <input
          id="{id}-{option.value}"
          type="radio"
          name={id}
          value={option.value}
          checked={value === option.value}
          onchange={() => onchange?.(option.value)}
        />
        <span class="text">{option.label}</span>
      </label>
    {/each}
  </div>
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

  input:checked + .text {
    background: var(--color-surface-card);
    color: var(--color-text);
    box-shadow: var(--shadow-xs);
  }

  input:focus-visible + .text {
    @include focus-ring;
  }
</style>
