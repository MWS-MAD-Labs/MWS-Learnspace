<script lang="ts">
  // A code of a fixed length typed one digit to a box. Typing moves on, Backspace moves back, a pasted code fills the boxes.
  type Props = {
    id: string;
    label: string;
    // Names a single box for a screen reader: "Code, digit 2 of 6".
    digitLabel: string;
    of: string;
    length: number;
    value: string;
    disabled?: boolean;
    // The label stays for screen readers when the heading above already says what to type.
    hideLabel?: boolean;
    error?: string;
    oninput: (value: string) => void;
  };

  let { id, label, digitLabel, of, length, value, disabled = false, hideLabel = false, error, oninput }: Props = $props();

  let boxes = $state<HTMLInputElement[]>([]);
  const digits = $derived(Array.from({ length }, (_, index) => value[index] ?? ""));
  const focus = (index: number) => boxes[Math.min(Math.max(index, 0), length - 1)]?.focus();
  const clean = (text: string) => text.replace(/\D/g, "").slice(0, length);

  function type(index: number, event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const typed = clean(input.value);
    if (typed === "") {
      // Emptied by hand: that digit goes. Anything else typed in the box is not a digit and is put back.
      if (input.value === "") oninput(value.slice(0, index) + value.slice(index + 1));
      else input.value = digits[index] ?? "";
      return;
    }
    input.value = digits[index] ?? "";
    const next = clean(value.slice(0, index) + typed + value.slice(index + 1));
    oninput(next);
    focus(Math.min(index + typed.length, length - 1));
  }

  function key(index: number, event: KeyboardEvent) {
    if (event.key === "Backspace" && !digits[index]) {
      event.preventDefault();
      oninput(value.slice(0, Math.max(index - 1, 0)) + value.slice(index));
      focus(index - 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focus(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focus(index + 1);
    }
  }

  function paste(event: ClipboardEvent) {
    const pasted = clean(event.clipboardData?.getData("text") ?? "");
    if (pasted === "") return;
    event.preventDefault();
    oninput(pasted);
    focus(Math.min(pasted.length, length - 1));
  }
</script>

<div class="field">
  <span class="label" class:hidden={hideLabel} id="{id}-label">{label}</span>
  <div class="boxes" role="group" aria-labelledby="{id}-label" aria-describedby={error ? `${id}-error` : undefined}>
    {#each digits as digit, index (index)}
      <input
        bind:this={boxes[index]}
        id="{id}-{index}"
        class:invalid={error}
        type="text"
        inputmode="numeric"
        autocomplete={index === 0 ? "one-time-code" : "off"}
        maxlength={length}
        aria-label="{digitLabel} {index + 1} {of} {length}"
        aria-invalid={error ? true : undefined}
        {disabled}
        value={digit}
        oninput={(event) => type(index, event)}
        onkeydown={(event) => key(index, event)}
        onpaste={paste}
        onfocus={(event) => event.currentTarget.select()}
      />
    {/each}
  </div>
  {#if error}<p class="error" id="{id}-error">{error}</p>{/if}
</div>

<style lang="scss">
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .label {
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1;

    &.hidden {
      @include visually-hidden;
    }
  }

  .boxes {
    display: flex;
    gap: var(--space-3);
  }

  input {
    flex: 1 1 0;
    min-width: 0;
    height: 3.5rem;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    font-size: var(--text-xl);
    font-weight: 600;
    text-align: center;
    box-shadow: var(--shadow-xs);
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

  .error {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
