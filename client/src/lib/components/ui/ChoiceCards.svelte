<script lang="ts" generics="T extends string">
  // One choice among a few, each a card with a title and an optional line under it. A disabled card stays visible.
  type Option = { value: T; label: string; detail?: string; note?: string; disabled?: boolean };

  type Props = {
    id: string;
    legend: string;
    options: readonly Option[];
    value?: T;
    onchange?: (value: T) => void;
    // The narrowest a card gets, so the cards fill the width in as many columns as fit.
    minWidth?: string;
  };

  let { id, legend, options, value, onchange, minWidth = "14rem" }: Props = $props();
</script>

<fieldset class="group">
  <legend class="legend">{legend}</legend>
  <div class="cards" style:--card-min={minWidth}>
    {#each options as option (option.value)}
      <label class="card" class:disabled={option.disabled} for="{id}-{option.value}">
        <input id="{id}-{option.value}" type="radio" name={id} value={option.value} checked={value === option.value} disabled={option.disabled} onchange={() => onchange?.(option.value)} />
        <span class="title">{option.label}</span>
        {#if option.detail}<span class="detail">{option.detail}</span>{/if}
        {#if option.note}<span class="note">{option.note}</span>{/if}
      </label>
    {/each}
  </div>
</fieldset>

<style lang="scss">
  .group {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .legend {
    margin-bottom: var(--space-2);
    padding: 0;
    font-weight: 600;
  }

  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(var(--card-min), 100%), 1fr));
    gap: var(--space-3);
  }

  .card {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-surface);
    cursor: pointer;

    &:hover:not(.disabled) {
      border-color: var(--color-primary);
    }

    &:has(input:checked) {
      border-color: var(--color-primary);
      background: var(--color-surface-sunken);
      box-shadow: inset 0 0 0 1px var(--color-primary);
    }

    &:has(input:focus-visible) {
      outline: 2px solid var(--color-focus);
      outline-offset: 2px;
    }

    &.disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .title {
    font-weight: 600;
  }

  .detail,
  .note {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
