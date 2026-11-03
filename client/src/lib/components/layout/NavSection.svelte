<script lang="ts">
  import { ChevronUp } from "@lucide/svelte";
  import { page } from "$app/state";
  import type { NavSection } from "#lib/constants/navigation.ts";
  import { layout } from "#lib/stores/layout.svelte.ts";
  import { isActivePath } from "#lib/utils/navigation.ts";
  import NavItemLink from "./NavItemLink.svelte";

  let { section }: { section: NavSection } = $props();

  const listId = $derived(`nav-section-${section.id}`);
  const open = $derived(!section.label || !layout.isCollapsed(section.id));
</script>

<div class="section">
  {#if section.label}
    <button
      type="button"
      class="heading"
      aria-expanded={open}
      aria-controls={listId}
      onclick={() => layout.toggleSection(section.id)}
    >
      <span>{section.label}</span>
      <span class="chevron" class:closed={!open}><ChevronUp size={14} aria-hidden="true" /></span>
    </button>
  {/if}

  {#if open}
    <ul id={listId}>
      {#each section.items as item (item.href)}
        <li><NavItemLink {item} active={isActivePath(page.url.pathname, item.href)} /></li>
      {/each}
    </ul>
  {/if}
</div>

<style lang="scss">
  .section {
    padding: var(--space-2) var(--space-3);
  }

  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    margin-bottom: var(--space-1);
    padding: var(--space-1) var(--space-3);
    border: none;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 500;
    cursor: pointer;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .chevron {
    display: inline-flex;
    @include transition(transform);

    &.closed {
      transform: rotate(180deg);
    }
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
