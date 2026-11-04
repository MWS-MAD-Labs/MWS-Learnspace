<script lang="ts">
  import type { Component } from "svelte";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import Spinner from "./Spinner.svelte";

  type Props = {
    label: string;
    variant?: ButtonVariant;
    type?: ButtonType;
    // Shown instead of the label on mobile only. Desktop always shows text.
    icon?: Component;
    loading?: boolean;
    disabled?: boolean;
    // For buttons that open something, such as the mobile menu.
    expanded?: boolean;
    controls?: string;
    // The id of a form the button submits, for a button outside it such as one in a dialog footer.
    form?: string;
    // For a button whose text alone does not say what it is for, such as Note in a table row.
    ariaLabel?: string;
    onclick?: (event: MouseEvent) => void;
  };

  let {
    label,
    variant = ButtonVariant.DEFAULT,
    type = ButtonType.BUTTON,
    icon: Icon,
    loading = false,
    disabled = false,
    expanded,
    controls,
    form,
    ariaLabel,
    onclick,
  }: Props = $props();
</script>

<button
  {type}
  class="button {variant}"
  class:has-icon={Icon}
  disabled={disabled || loading}
  aria-busy={loading}
  aria-label={ariaLabel ?? (Icon ? label : undefined)}
  aria-expanded={expanded}
  aria-controls={controls}
  {form}
  {onclick}
>
  <span class="label" class:hidden={loading}>{label}</span>
  {#if Icon}
    <span class="icon" class:hidden={loading} aria-hidden="true"><Icon size={18} /></span>
  {/if}
  {#if loading}
    <span class="loader" data-testid="button-spinner"><Spinner /></span>
  {/if}
</button>

<style lang="scss">
  .button {
    @include button-base;
    padding: 0 var(--space-4);
  }

  .default {
    @include button-default;
  }

  .outline {
    @include button-outline;
  }

  .ghost {
    @include button-ghost;
  }

  .hidden {
    visibility: hidden;
  }

  .icon {
    display: none;
  }

  .loader {
    position: absolute;
    display: inline-flex;
  }

  @include mobile {
    .has-icon {
      padding: 0;
      width: var(--control-height);

      .label {
        display: none;
      }

      .icon {
        display: inline-flex;
      }
    }
  }
</style>
