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
    onblur?: (event: FocusEvent) => void;
    // Hides the label from sight when a code or heading beside the field already names it.
    hideLabel?: boolean;
    placeholder?: string;
    // A button at the right of the label (Last Week).
    action?: Snippet;
    // Grows with the text up to the component's maximum height.
    autoGrow?: boolean;
    // Joins visual line breaks copied from documents while preserving paragraph breaks.
    normalizeParagraphPaste?: boolean;
  };

  let { id, label, value = $bindable(""), maxlength, rows = 3, disabled = false, required = false, error, oninput, onblur, action, hideLabel = false, placeholder, autoGrow = false, normalizeParagraphPaste = false }: Props = $props();
  let element = $state<HTMLTextAreaElement>();
  const resize = () => {
    if (!autoGrow || !element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 512)}px`;
    element.style.overflowY = element.scrollHeight > 512 ? "auto" : "hidden";
  };
  $effect(() => {
    value;
    autoGrow;
    resize();
  });
  const paste = (event: ClipboardEvent) => {
    if (!normalizeParagraphPaste) return;
    event.preventDefault();
    const source = event.clipboardData?.getData("text/plain") ?? "";
    const normalized = source
      .replace(/\r\n?/g, "\n")
      .replace(/\n{2,}/g, "\u0000")
      .replace(/[ \t]*\n[ \t]*/g, " ")
      .replace(/\u0000/g, "\n\n");
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? start;
    value = `${value.slice(0, start)}${normalized}${value.slice(end)}`;
    oninput?.(value);
    requestAnimationFrame(resize);
  };
</script>

<div class="field">
  <div class="top" class:bare={hideLabel && !action}>
    <label for={id} class:required class:hidden={hideLabel}>{label}</label>
    {@render action?.()}
  </div>
  <textarea
    {id}
    rows={autoGrow ? 1 : rows}
    {placeholder}
    {maxlength}
    {disabled}
    bind:value
    class:invalid={error}
    class:autogrow={autoGrow}
    bind:this={element}
    onpaste={paste}
    {onblur}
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

  .bare {
    display: contents;
  }

  label {
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;

    &.required::after {
      color: var(--color-danger);
      content: " *";
    }

    &.hidden {
      @include visually-hidden;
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

    &.autogrow {
      min-height: 7rem;
      max-height: 32rem;
      overflow-y: hidden;
      resize: vertical;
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
