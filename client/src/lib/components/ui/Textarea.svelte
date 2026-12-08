<script lang="ts">
  import type { Snippet } from "svelte";
  type Props = {
    id: string;
    label: string;
    value?: string;
    maxlength: number;
    rows?: number;
    disabled?: boolean;
    // Marks the label with a star and tells screen readers it is required.
    required?: boolean;
    error?: string;
    oninput?: (value: string) => void;
    // A button at the right of the label (Last Week).
    action?: Snippet;
  };

  let { id, label, value = $bindable(""), maxlength, rows = 3, disabled = false, required = false, error, oninput, action }: Props = $props();
</script>

<div class="field">
  <div class="top">
    <label for={id} class:required>{label}</label>
    {@render action?.()}
  </div>
  <textarea
    {id}
    {rows}
    {maxlength}
    {disabled}
    bind:value
    class:invalid={error}
    aria-required={required ? true : undefined}
    aria-invalid={error ? true : undefined}
    aria-describedby="{id}-count{error ? ` ${id}-error` : ''}"
    oninput={(event) => oninput?.(event.currentTarget.value)}
  ></textarea>
  <div class="foot">
    {#if error}
      <p class="error" id="{id}-error">{error}</p>
    {/if}
    <p class="count" id="{id}-count">{value.length}/{maxlength}</p>
  </div>
</div>

<style lang="scss">
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  label {
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }
  }

  textarea {
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    font-size: var(--text-sm);
    box-shadow: var(--shadow-xs);
    resize: vertical;
    @include transition(border-color, box-shadow);

    &:focus-visible {
      @include field-focus;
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
