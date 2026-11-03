<script lang="ts">
  import type { NavItem } from "#lib/constants/navigation.ts";

  let { item, active }: { item: NavItem; active: boolean } = $props();
</script>

<a href={item.href} class="nav-item" aria-current={active ? "page" : undefined}>
  <item.icon size={16} aria-hidden="true" />
  <span>{item.label}</span>
</a>

<style lang="scss">
  .nav-item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 2rem;
    padding: 0 var(--space-3);
    border-radius: var(--radius-md);
    color: var(--color-text);
    font-size: var(--text-sm);
    text-decoration: none;
    @include transition(background-color);

    &:hover {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &[aria-current="page"] {
      background: var(--color-accent);
      font-weight: 500;
    }
  }
</style>
