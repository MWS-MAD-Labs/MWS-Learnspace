<script lang="ts">
  import type { Component } from "svelte";
  import { ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import Spinner from "./Spinner.svelte";

  type Props = {
    label: string;
    variant?: ButtonVariant;
    size?: ButtonSize;
    type?: ButtonType;
    icon?: Component;
    // An icon before the label on every screen, such as the plus of Add. `icon` instead replaces the label on a phone.
    leading?: Component;
    loading?: boolean;
    disabled?: boolean;
    expanded?: boolean;
    controls?: string;
    form?: string;
    ariaLabel?: string;
    // Said on hover, such as why a button is off.
    title?: string;
    onclick?: (event: MouseEvent) => void;
  };

  let {
    label,
    variant = ButtonVariant.DEFAULT,
    size = ButtonSize.DEFAULT,
    type = ButtonType.BUTTON,
    icon: Icon,
    leading: Leading,
    loading = false,
    disabled = false,
    expanded,
    controls,
    form,
    ariaLabel,
    title,
    onclick,
  }: Props = $props();
</script>

<button
  {type}
  class="button {variant} {size}"
  class:has-icon={Icon}
  disabled={disabled || loading}
  aria-busy={loading}
  aria-label={ariaLabel ?? (Icon ? label : undefined)}
  aria-expanded={expanded}
  aria-controls={controls}
  {form}
  {title}
  {onclick}
>
  {#if Leading}<span class="leading" class:hidden={loading} aria-hidden="true"><Leading size={16} strokeWidth={1.5} /></span>{/if}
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

  // The size of the controls inside the sections of a page.
  .compact {
    min-height: 2.25rem;
    padding: 0 var(--space-3);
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

  .link {
    @include button-link;
  }

  .link.compact {
    min-height: 1.75rem;
    padding: 0 var(--space-2);
  }

  .hidden {
    visibility: hidden;
  }

  .leading {
    display: inline-flex;
    margin-right: calc(var(--space-1) * -0.5);
    color: var(--color-primary);
  }

  .default .leading {
    color: inherit;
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
