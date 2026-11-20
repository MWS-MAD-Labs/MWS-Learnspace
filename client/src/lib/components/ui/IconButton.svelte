<script lang="ts">
  import type { Component } from "svelte";
  import { ButtonType, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";

  // A square button with an icon and no text, on every screen size. The label is its name for
  // screen readers and its tooltip, so it is required.
  type Props = {
    label: string;
    icon: Component;
    variant?: ButtonVariant;
    size?: IconButtonSize;
    type?: ButtonType;
    disabled?: boolean;
    // For a button that opens a menu.
    haspopup?: "menu";
    expanded?: boolean;
    controls?: string;
    element?: HTMLButtonElement;
    onclick?: (event: MouseEvent) => void;
    onkeydown?: (event: KeyboardEvent) => void;
  };

  let {
    label,
    icon: Icon,
    variant = ButtonVariant.OUTLINE,
    size = IconButtonSize.DEFAULT,
    type = ButtonType.BUTTON,
    disabled = false,
    haspopup,
    expanded,
    controls,
    element = $bindable(),
    onclick,
    onkeydown,
  }: Props = $props();
</script>

<button
  bind:this={element}
  {type}
  class="icon-button {variant} {size}"
  {disabled}
  aria-label={label}
  title={label}
  aria-haspopup={haspopup}
  aria-expanded={expanded}
  aria-controls={controls}
  {onclick}
  {onkeydown}
>
  <Icon size={size === IconButtonSize.COMPACT ? 14 : 16} aria-hidden="true" />
</button>

<style lang="scss">
  .icon-button {
    @include button-base;
    flex-shrink: 0;
    width: var(--control-height);
    padding: 0;
  }

  .compact {
    min-height: 1.5rem;
    width: 1.5rem;
  }

  .default {
    @include button-default;
  }

  .outline {
    @include button-outline;
  }

  // A bare icon for the actions of a row: no border or background, burgundy, with a soft tint only on hover and focus.
  .ghost {
    @include button-ghost;
    color: var(--color-primary);

    &:hover:not(:disabled),
    &:focus-visible {
      background: var(--color-primary-soft);
      color: var(--color-primary-hover);
    }
  }
</style>
