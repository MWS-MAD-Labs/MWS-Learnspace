<script lang="ts">
  import { Search, X } from "@lucide/svelte";
  import { InputType } from "#lib/constants/ui.ts";
  import TextInput from "./TextInput.svelte";

  type Props = {
    id: string;
    label: string;
    placeholder: string;
    value?: string;
    maxlength: number;
    clearLabel: string;
    oninput: (value: string) => void;
    onsubmit?: () => void;
    onclear?: () => void;
    submitLabel?: string;
    hideLabel?: boolean;
  };

  let { id, label, placeholder, value = "", maxlength, clearLabel, oninput, onsubmit, onclear, submitLabel = label, hideLabel = true }: Props = $props();
  let input = $state<HTMLInputElement>();

  const clear = () => {
    oninput("");
    onclear?.();
    queueMicrotask(() => input?.focus());
  };
</script>

<div class="search">
  <TextInput bind:element={input} {id} {label} type={InputType.SEARCH} {placeholder} {maxlength} {hideLabel} simpleFocus {value} {oninput} />
  {#if value}
    <button type="button" class="clear" aria-label={clearLabel} title={clearLabel} onclick={clear}><X size={15} aria-hidden="true" /></button>
  {/if}
  {#if onsubmit}
    <button
      type="submit"
      class="search-icon submit"
      aria-label={submitLabel}
      title={submitLabel}
      onclick={(event) => {
        event.preventDefault();
        onsubmit();
      }}
    ><Search size={17} aria-hidden="true" /></button>
  {:else}
    <span class="search-icon" aria-hidden="true"><Search size={17} /></span>
  {/if}
</div>

<style lang="scss">
  .search {
    position: relative;
    width: min(100%, 25rem);

    :global(input) {
      width: 100%;
      padding-right: calc(2 * var(--control-height));
    }
  }

  .search-icon,
  .clear {
    position: absolute;
    z-index: 1;
    bottom: 0;
    display: inline-flex;
  }

  .search-icon {
    right: 0;
    align-items: center;
    justify-content: center;
    width: var(--control-height);
    height: var(--control-height);
    border-radius: 0 var(--radius-md) var(--radius-md) 0;
    background: var(--color-primary);
    color: var(--color-text-inverse);
    pointer-events: none;
  }

  .submit {
    padding: 0;
    border: none;
    cursor: pointer;
    pointer-events: auto;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .clear {
    right: var(--control-height);
    display: inline-grid;
    width: var(--control-height);
    height: var(--control-height);
    padding: 0;
    place-items: center;
    border: none;
    background: transparent;
    color: var(--color-text-muted);
    cursor: pointer;

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
