<script lang="ts">
  import { ShellText } from "#lib/constants/copy.ts";
  import { NAV_SECTIONS, type NavSection as Section } from "#lib/constants/navigation.ts";
  import { visibleNavSections } from "#lib/utils/navigation.ts";
  import type { Me } from "#lib/validation/auth.ts";
  import HubLink from "./HubLink.svelte";
  import NavSection from "./NavSection.svelte";
  import UserCard from "./UserCard.svelte";

  let { user, sections = NAV_SECTIONS }: { user: Me; sections?: readonly Section[] } = $props();

  const visible = $derived(visibleNavSections(user.permissions, sections));
</script>

<div class="sidebar">
  <div class="brand">
    <span class="mark" aria-hidden="true">{ShellText.BRAND_MARK}</span>
    <span class="name">{ShellText.BRAND}</span>
  </div>

  <nav class="nav" aria-label={ShellText.NAVIGATION}>
    {#each visible as section (section.id)}
      <NavSection {section} />
    {/each}
  </nav>

  <div class="bottom">
    <HubLink homeUrl={user.hub.home_url} />
    <UserCard email={user.email} role={user.role} />
  </div>
</div>

<style lang="scss">
  .sidebar {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-4) var(--space-2);
  }

  .mark {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: var(--radius-md);
    background: var(--color-primary);
    color: var(--color-text-inverse);
    font-family: var(--font-heading);
    font-weight: 600;
  }

  .name {
    font-family: var(--font-heading);
    font-size: var(--text-md);
    font-weight: 600;
  }

  .nav {
    flex: 1;
    overflow-y: auto;
  }

  .bottom {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
