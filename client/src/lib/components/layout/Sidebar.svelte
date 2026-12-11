<script lang="ts">
  import { PanelLeftClose, PanelLeftOpen } from "@lucide/svelte";
  import { BrandLogo } from "#lib/components/ui/index.ts";
  import { ShellText } from "#lib/constants/copy.ts";
  import { NAV_SECTIONS, type NavSection as Section } from "#lib/constants/navigation.ts";
  import { visibleNavSections } from "#lib/utils/navigation.ts";
  import type { Me } from "#lib/validation/auth.ts";
  import HubLink from "./HubLink.svelte";
  import NavSection from "./NavSection.svelte";
  import UserCard from "./UserCard.svelte";

  type Props = { user: Me; sections?: readonly Section[]; collapsed?: boolean; ontoggle?: () => void };

  let { user, sections = NAV_SECTIONS, collapsed = false, ontoggle }: Props = $props();

  const visible = $derived(visibleNavSections(user.permissions, sections));
  const toggleLabel = $derived(collapsed ? ShellText.EXPAND_MENU : ShellText.COLLAPSE_MENU);
</script>

<div class="sidebar" class:collapsed>
  <div class="head">
    {#if !collapsed}<BrandLogo label={ShellText.BRAND} padded={false} />{/if}
    {#if ontoggle}
      <button type="button" class="toggle" aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed} onclick={ontoggle}>
        {#if collapsed}<PanelLeftOpen size={16} strokeWidth={1.5} aria-hidden="true" />{:else}<PanelLeftClose size={16} strokeWidth={1.5} aria-hidden="true" />{/if}
      </button>
    {/if}
  </div>

  <nav class="nav" aria-label={ShellText.NAVIGATION}>
    {#each visible as section, index (section.id)}
      <NavSection {section} {collapsed} first={index === 0} />
    {/each}
  </nav>

  <div class="footer">
    <HubLink homeUrl={user.hub.home_url} {collapsed} />
    <UserCard email={user.email} fullName={user.full_name} role={user.role} {collapsed} />
  </div>
</div>

<style lang="scss">
  .sidebar {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .head {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    height: 4rem;
    padding: 0 var(--space-3) 0 var(--space-5);
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .toggle {
    display: inline-flex;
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
    @include transition(background-color);

    &:hover {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .nav {
    display: flex;
    flex: 1;
    flex-direction: column;
    padding: var(--space-4) var(--space-3);
    overflow-y: auto;
  }

  .footer {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .collapsed {
    .head {
      justify-content: center;
      padding: 0;
    }

    .nav,
    .footer {
      padding-right: var(--space-2);
      padding-left: var(--space-2);
    }
  }
</style>
