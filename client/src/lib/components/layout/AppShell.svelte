<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { ShellText } from "#lib/constants/copy.ts";
  import { attention } from "#lib/stores/attention.svelte.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { layout } from "#lib/stores/layout.svelte.ts";
  import { ATTENTION_SOURCES } from "#lib/utils/attention-sources.ts";
  import type { Me } from "#lib/validation/auth.ts";
  import ShellHeader from "./ShellHeader.svelte";
  import Sidebar from "./Sidebar.svelte";

  let { user, children }: { user: Me; children: Snippet } = $props();

  const SIDEBAR_ID = "app-sidebar";

  $effect(() => layout.onNavigate(page.url.pathname));

  $effect(() => layout.restoreSidebar());
  $effect(() => layout.watchViewport());

  // The menu items with something waiting for the person carry a red dot.
  $effect(() => attention.start(user.permissions, ATTENTION_SOURCES));

  // Every page that picks a day needs the holidays, so they load once, as soon as the user is in.
  $effect(() => {
    void holidays.ensureLoaded();
  });
</script>

<svelte:window onkeydown={(event) => layout.onKeydown(event)} />

<div class="shell" class:collapsed={layout.railShown}>
  <aside id={SIDEBAR_ID} class="sidebar" class:open={layout.menuOpen}>
    <Sidebar {user} collapsed={layout.railShown} ontoggle={layout.desktop ? () => layout.toggleSidebar() : undefined} />
  </aside>

  {#if layout.menuOpen}
    <button type="button" class="backdrop" aria-label={ShellText.CLOSE_MENU} onclick={() => layout.closeMenu()}></button>
  {/if}

  <div class="body">
    <ShellHeader menuId={SIDEBAR_ID} />
    <main class="content">
      {@render children()}
    </main>
  </div>
</div>

<style lang="scss">
  $sidebar-width: 16rem;
  $rail-width: 4rem;

  .shell {
    min-height: 100vh;
    --sidebar-width: #{$sidebar-width};

    &.collapsed {
      --sidebar-width: #{$rail-width};
    }
  }

  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 40;
    width: var(--sidebar-width);
    border-right: 1px solid var(--color-border-subtle);
    background: var(--color-surface);
  }

  .body {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
    margin-left: var(--sidebar-width);
  }

  // The page fills the width beside the sidebar, open or folded. Long text keeps its own reading width.
  .content {
    width: 100%;
    padding: var(--space-8);
  }

  .backdrop {
    display: none;
  }

  @include below-desktop {
    .sidebar {
      width: $sidebar-width;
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

    .body {
      margin-left: 0;
    }

    .content {
      padding: var(--space-5) var(--space-4);
    }
  }
</style>
