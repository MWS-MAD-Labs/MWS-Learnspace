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
    min-height: 1.75rem;
    width: 1.75rem;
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
</style>
