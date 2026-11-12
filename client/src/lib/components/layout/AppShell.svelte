<script lang="ts">
  import { Menu } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { Button } from "#lib/components/ui/index.ts";
  import { ShellText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { attention } from "#lib/stores/attention.svelte.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { layout } from "#lib/stores/layout.svelte.ts";
  import { ATTENTION_SOURCES } from "#lib/utils/attention-sources.ts";
  import type { Me } from "#lib/validation/auth.ts";
  import Sidebar from "./Sidebar.svelte";

  let { user, children }: { user: Me; children: Snippet } = $props();

  const SIDEBAR_ID = "app-sidebar";

  $effect(() => layout.onNavigate(page.url.pathname));

  // The menu items with something waiting for the person carry a red dot.
  $effect(() => attention.start(user.permissions, ATTENTION_SOURCES));

  // Every page that picks a day needs the holidays, so they load once, as soon as the user is in.
  $effect(() => {
    void holidays.ensureLoaded();
  });
</script>

<svelte:window onkeydown={(event) => layout.onKeydown(event)} />

<div class="shell">
  <header class="topbar">
    <p class="brand">{ShellText.BRAND}</p>
    <Button
      variant={ButtonVariant.GHOST}
      label={ShellText.OPEN_MENU}
      icon={Menu}
      expanded={layout.menuOpen}
      controls={SIDEBAR_ID}
      onclick={() => layout.toggleMenu()}
    />
  </header>

  <aside id={SIDEBAR_ID} class="sidebar" class:open={layout.menuOpen}>
    <Sidebar {user} />
  </aside>

  {#if layout.menuOpen}
    <button type="button" class="backdrop" aria-label={ShellText.CLOSE_MENU} onclick={() => layout.closeMenu()}></button>
  {/if}

  <main class="content">
    {@render children()}
  </main>
</div>

<style lang="scss">
  $sidebar-width: 16rem;

  .shell {
    min-height: 100vh;
  }

  .topbar {
    display: none;
  }

  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 40;
    width: $sidebar-width;
    border-right: 1px solid var(--color-border-subtle);
    background: var(--color-sidebar);
  }

  .content {
    margin-left: $sidebar-width;
    padding: var(--space-8);
  }

  .backdrop {
    display: none;
  }

  @include below-desktop {
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: var(--space-3) var(--space-4);
      border-bottom: 1px solid var(--color-border-subtle);
      background: var(--color-surface-card);
    }

    .brand {
      color: var(--color-primary);
      font-family: var(--font-heading);
      font-size: var(--text-lg);
      font-weight: 600;
    }

    .sidebar {
      transform: translateX(-100%);
      @include transition(transform);

      &.open {
        transform: none;
        box-shadow: var(--shadow-md);
      }
    }

    .backdrop {
      position: fixed;
      inset: 0;
      z-index: 35;
      display: block;
      border: none;
      background: var(--color-backdrop);
    }

    .content {
      margin-left: 0;
      padding: var(--space-5) var(--space-4);
    }
  }
</style>
