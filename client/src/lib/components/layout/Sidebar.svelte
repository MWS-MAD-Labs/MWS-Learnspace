<script lang="ts">
  import { BrandLogo } from "#lib/components/ui/index.ts";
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
    <BrandLogo label={ShellText.BRAND} />
  </div>

  <nav class="nav" aria-label={ShellText.NAVIGATION}>
    {#each visible as section (section.id)}
      <NavSection {section} />
    {/each}
  </nav>

  <div class="footer">
    <HubLink homeUrl={user.hub.home_url} />
    <div class="profile">
      <UserCard email={user.email} fullName={user.full_name} />
    </div>
  </div>
</div>

<style lang="scss">
  .sidebar {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  .brand {
    padding: var(--space-2) var(--space-2) 0;
  }

  .nav {
    flex: 1;
    overflow-y: auto;
  }

  .footer {
    display: flex;
    flex-direction: column;
    padding: var(--space-2) var(--space-3) 0;
  }

  .profile {
    margin-top: var(--space-2);
    padding: var(--space-2) 0 var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
