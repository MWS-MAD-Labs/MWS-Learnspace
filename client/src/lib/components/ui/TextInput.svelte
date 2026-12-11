<script lang="ts">
  import { InputType } from "#lib/constants/ui.ts";

  type Props = {
    id: string;
    label: string;
    value?: string;
    type?: InputType;
    placeholder?: string;
    maxlength?: number;
    // For DATE and NUMBER fields.
    min?: string | number;
    max?: string | number;
    disabled?: boolean;
    // The label stays for screen readers when the field explains itself.
    hideLabel?: boolean;
    // A muted word inside the box before the value ("From"), for an input whose label is hidden.
    prefix?: string;
    // Shows "n/max" under the field. Needs maxlength.
    showCount?: boolean;
    // Marks the field with a star in the label and tells screen readers it is required.
    required?: boolean;
    error?: string;
    simpleFocus?: boolean;
    element?: HTMLInputElement;
    oninput?: (value: string) => void;
  };

  let {
    id,
    label,
    value = $bindable(""),
    required = false,
    type = InputType.TEXT,
    placeholder,
    maxlength,
    min,
    max,
    disabled = false,
    hideLabel = false,
    prefix,
    showCount = false,
    error,
    simpleFocus = false,
    element = $bindable(),
    oninput,
  }: Props = $props();
</script>

<div class="field" class:has-prefix={prefix} style:--prefix-ch={prefix ? prefix.length + 1 : undefined}>
  {#if prefix}<span class="prefix" aria-hidden="true">{prefix}</span>{/if}
  <label for={id} class:hidden={hideLabel} class:required>{label}</label>
  <input
    bind:this={element}
    {id}
    {type}
    {placeholder}
    {maxlength}
    {min}
    {max}
    {disabled}
    bind:value
    class:invalid={error}
    class:simple-focus={simpleFocus}
    aria-required={required ? true : undefined}
    aria-invalid={error ? true : undefined}
    aria-describedby={[showCount ? `${id}-count` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}
    oninput={(event) => oninput?.(event.currentTarget.value)}
  />
  {#if (showCount && maxlength !== undefined) || error}
    <div class="foot">
      {#if error}
        <p class="error" id="{id}-error">{error}</p>
      {/if}
      {#if showCount && maxlength !== undefined}
        <p class="count" id="{id}-count">{value.length}/{maxlength}</p>
      {/if}
    </div>
  {/if}
</div>

<style lang="scss">
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .has-prefix {
    position: relative;

    input {
      padding-left: calc(var(--space-3) + var(--prefix-ch) * 1ch);
    }
  }

  .prefix {
    position: absolute;
    bottom: 0;
    left: var(--space-3);
    display: flex;
    align-items: center;
    height: var(--control-height);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    pointer-events: none;
  }

  label {
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;

    &.hidden {
      @include visually-hidden;
    }

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  input {
    min-height: var(--control-height);
    padding: 0 var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    font-size: var(--text-sm);
    box-shadow: var(--shadow-xs);
    @include transition(border-color, box-shadow);

    &::placeholder {
      color: var(--color-text-placeholder);
    }

    &:focus-visible {
      @include field-focus;
    }

    &.simple-focus:focus-visible {
      border-color: var(--color-primary);
      box-shadow: var(--shadow-xs);
      outline: none;
    }

    &[type="search"]::-webkit-search-cancel-button {
      appearance: none;
    }

    &.invalid {
      border-color: var(--color-danger);
    }

    &:disabled {
      background: var(--color-disabled);
      color: var(--color-disabled-text);
      cursor: not-allowed;
      box-shadow: none;
    }
  }

  .foot {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .count {
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: right;
  }

  .error {
    color: var(--color-danger);
    font-size: var(--text-xs);
  }
</style>
