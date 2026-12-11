<script lang="ts">
  import { Menu } from "@lucide/svelte";
  import { page } from "$app/state";
  import { ShellText } from "#lib/constants/copy.ts";
  import { headerClock } from "#lib/stores/header-clock.svelte.ts";
  import { layout } from "#lib/stores/layout.svelte.ts";
  import { breadcrumbFor } from "#lib/utils/navigation.ts";

  // The bar above every page: where the person is, and the school's day and time. Below desktop it also opens the menu.
  let { menuId }: { menuId: string } = $props();

  const crumb = $derived(breadcrumbFor(page.url.pathname));
  $effect(() => headerClock.start());
</script>

<header class="shell-header">
  <button type="button" class="menu" aria-label={ShellText.OPEN_MENU} title={ShellText.OPEN_MENU} aria-expanded={layout.menuOpen} aria-controls={menuId} onclick={() => layout.toggleMenu()}>
    <Menu size={16} strokeWidth={1.5} aria-hidden="true" />
  </button>
  {#if crumb}
    <nav class="crumbs" aria-label={ShellText.BREADCRUMB}>
      {#if crumb.section}<span>{crumb.section}</span><span aria-hidden="true">/</span>{/if}
      <span class="current" aria-current="page">{crumb.page}</span>
    </nav>
  {/if}
  <span class="time">{headerClock.label}</span>
</header>

<style lang="scss">
  .shell-header {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--space-4);
    height: 4rem;
    padding: 0 var(--space-8);
    border-bottom: 1px solid var(--color-border-subtle);
    background: var(--color-surface-page);
  }

  .menu {
    display: none;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: none;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text-muted);
    cursor: pointer;

    &:hover {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .crumbs {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    white-space: nowrap;
  }

  .current {
    overflow: hidden;
    color: var(--color-text);
    font-weight: 500;
    text-overflow: ellipsis;
  }

  .time {
    margin-left: auto;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  @include below-desktop {
    .shell-header {
      position: sticky;
      top: 0;
      z-index: 30;
      gap: var(--space-3);
      padding: 0 var(--space-4);
    }

    .menu {
      display: inline-flex;
    }
  }

  @include mobile {
    .time {
      display: none;
    }
  }
</style>
