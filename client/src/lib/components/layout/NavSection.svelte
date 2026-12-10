<script lang="ts">
  import { page } from "$app/state";
  import type { NavSection } from "#lib/constants/navigation.ts";
  import { isActivePath } from "#lib/utils/navigation.ts";
  import NavItemLink from "./NavItemLink.svelte";

  // A group of the menu. Its label shows on the full sidebar; folded to icons, a hairline parts it from the group above.
  let { section, collapsed = false, first = false }: { section: NavSection; collapsed?: boolean; first?: boolean } = $props();

  const labelId = $derived(`nav-section-${section.id}`);
</script>

<div class="section" class:first class:collapsed>
  {#if section.label && !collapsed}<span id={labelId} class="label">{section.label}</span>{/if}
  {#if collapsed && !first}<span class="divider" aria-hidden="true"></span>{/if}
  <ul aria-labelledby={section.label && !collapsed ? labelId : undefined} aria-label={collapsed ? section.label : undefined}>
    {#each section.items as item (item.href)}
      <li><NavItemLink {item} {collapsed} active={isActivePath(page.url.pathname, item.href)} /></li>
    {/each}
  </ul>
</div>

<style lang="scss">
  .section {
    display: flex;
    flex-direction: column;
    padding-top: var(--space-6);

    &.collapsed {
      padding-top: 0.625rem;
    }

    &.first {
      padding-top: 0;
    }
  }

  .label {
    padding: 0 var(--space-2) var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .divider {
    height: 1px;
    margin: 0 var(--space-2) 0.625rem;
    background: var(--color-border-subtle);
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
