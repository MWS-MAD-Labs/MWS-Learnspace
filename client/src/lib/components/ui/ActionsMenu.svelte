<script lang="ts">
  import { ChevronDown, MoreHorizontal, Plus } from "@lucide/svelte";
  import { onMount, type Component } from "svelte";
  import { ButtonLabel } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonSize, ButtonVariant, IconButtonSize, KeyboardKey } from "#lib/constants/ui.ts";
  import { FloatingAlign, floating } from "#lib/utils/floating.ts";
  import Button from "./Button.svelte";
  import IconButton from "./IconButton.svelte";

  // `current` marks the item being looked at; `mark` is a dot after the label with a word for what it says.
  // `hint` is a muted word at the right; `title` says the item in full for the tooltip and screen readers.
  export type ActionMenuItem = { label: string; disabled?: boolean; current?: boolean; hint?: string; title?: string; mark?: { label: string; tone: BadgeTone.SUCCESS | BadgeTone.WARNING | BadgeTone.DANGER }; action: () => void };

  // `icon` is what the button shows; the three dots by default. `text` shows a word with a chevron instead, such as More after a row of tabs.
  // `add` makes it the Add button of a header, for a choice of what to add; off when there is nothing to choose.
  type Props = { id: string; label: string; items: readonly ActionMenuItem[]; icon?: Component; text?: string; add?: boolean };
  let { id, label, items, icon = MoreHorizontal, text, add = false }: Props = $props();
  let open = $state(false);
  let trigger = $state<HTMLButtonElement>();
  let menu = $state<HTMLDivElement>();

  const enabledItems = () => Array.from(menu?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
  const close = (restoreFocus = false) => {
    open = false;
    if (restoreFocus) queueMicrotask(() => trigger?.focus({ preventScroll: true }));
  };
  const openMenu = (anchor?: HTMLButtonElement) => {
    if (anchor) trigger = anchor;
    open = true;
    queueMicrotask(() => enabledItems()[0]?.focus());
  };
  const toggle = (event: MouseEvent) => (open ? close() : openMenu(event.currentTarget as HTMLButtonElement));
  const openOnKey = (event: KeyboardEvent) => {
    if (!open && (event.key === KeyboardKey.ARROW_DOWN || event.key === KeyboardKey.ENTER || event.key === KeyboardKey.SPACE)) {
      event.preventDefault();
      openMenu(event.currentTarget as HTMLButtonElement);
    }
  };
  const move = (event: KeyboardEvent) => {
    const buttons = enabledItems();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === KeyboardKey.ESCAPE) {
      event.preventDefault();
      close(true);
    } else if (event.key === KeyboardKey.ARROW_DOWN || event.key === KeyboardKey.ARROW_UP) {
      event.preventDefault();
      const step = event.key === KeyboardKey.ARROW_DOWN ? 1 : -1;
      buttons[(current + step + buttons.length) % buttons.length]?.focus();
    } else if (event.key === KeyboardKey.HOME || event.key === KeyboardKey.END) {
      event.preventDefault();
      buttons[event.key === KeyboardKey.HOME ? 0 : buttons.length - 1]?.focus();
    }
  };

  onMount(() => {
    const outside = (event: MouseEvent) => {
      const path = event.composedPath();
      if (open && !path.includes(menu as EventTarget) && !path.includes(trigger as EventTarget)) close();
    };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  });
</script>

<div class="actions-menu">
  {#if add}
    <Button label={ButtonLabel.ADD} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} leading={Plus} ariaLabel={label} title={label} expanded={open} controls={id} disabled={items.length === 0} onclick={toggle} />
  {:else if text}
    <button
      bind:this={trigger}
      type="button"
      class="text-trigger"
      aria-label={label}
      title={label}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={id}
      onclick={toggle}
      onkeydown={openOnKey}
    >
      {text}<ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
    </button>
  {:else}
    <IconButton
      bind:element={trigger}
      {label}
      {icon}
      variant={ButtonVariant.GHOST}
      size={IconButtonSize.COMPACT}
      haspopup="menu"
      expanded={open}
      controls={id}
      onclick={toggle}
      onkeydown={openOnKey}
    />
  {/if}
  {#if open}
    <div
      use:floating={{ trigger: () => trigger, align: FloatingAlign.END }}
      bind:this={menu}
      {id}
      class="menu"
      role="menu"
      tabindex="-1"
      onmousedown={(event) => event.stopPropagation()}
      onclick={(event) => event.stopPropagation()}
      onkeydown={move}
    >
      {#each items as item (item.label)}
        <button
          type="button"
          role="menuitem"
          aria-current={item.current ? "true" : undefined}
          disabled={item.disabled}
          title={item.title}
          aria-label={item.title}
          onclick={() => {
            item.action();
            close(true);
          }}><span class="label">{item.label}</span>{#if item.hint}<span class="hint">{item.hint}</span>{/if}{#if item.mark}<span class="mark" class:warning={item.mark.tone === BadgeTone.WARNING} class:danger={item.mark.tone === BadgeTone.DANGER} role="img" aria-label={item.mark.label} title={item.mark.label}></span>{/if}</button
        >
      {/each}
    </div>
  {/if}
</div>

<style lang="scss">
  .actions-menu {
    display: inline-flex;
  }

  // Looks like a tab of the row it closes.
  .text-trigger {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    min-height: 2.5rem;
    padding: 0;
    border: none;
    background: none;
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
    @include transition(color);

    &:hover,
    &[aria-expanded="true"] {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .menu {
    z-index: 1000;
    display: flex;
    flex-direction: column;
    width: max-content;
    min-width: 10rem;
    overflow-y: auto;
    pointer-events: auto;
    padding: var(--space-1);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md);
  }

  .mark {
    display: inline-block;
    width: 0.5rem;
    height: 0.5rem;
    flex: none;
    margin-inline-start: auto;
    border-radius: 50%;
    background: var(--color-success);

    &.warning {
      background: var(--color-warning);
    }

    &.danger {
      background: var(--color-danger);
    }
  }

  .hint {
    margin-inline-start: auto;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
    white-space: nowrap;
  }

  .menu button {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    max-width: 20rem;
    white-space: normal;
    overflow-wrap: anywhere;
    padding: var(--space-2) var(--space-3);
    border: none;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;

    &:hover,
    &:focus-visible {
      background: var(--color-accent);
      outline: none;
    }

    &[aria-current="true"] {
      font-weight: 600;
    }

    &:disabled {
      color: var(--color-disabled-text);
      cursor: not-allowed;
    }
  }
</style>
