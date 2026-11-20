<script lang="ts">
  import { activeTabHref } from "#lib/utils/tabs.ts";

  type Tab = { label: string; href: string };

  let { label, tabs, current }: { label: string; tabs: readonly Tab[]; current: string } = $props();

  const active = $derived(activeTabHref(tabs, current));
</script>

<nav class="tabs" aria-label={label}>
  {#each tabs as tab (tab.href)}
    <a href={tab.href} class="tab" aria-current={tab.href === active ? "page" : undefined}>{tab.label}</a>
  {/each}
</nav>

<style lang="scss">
  .tabs {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    gap: var(--space-6);
    border-bottom: 1px solid var(--color-border-subtle);
    overflow-x: visible;
  }

  .tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 2.5rem;
    padding: 0 var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    @include transition(color);

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &[aria-current="page"] {
      color: var(--color-primary);

      &::after {
        position: absolute;
        right: 0;
        bottom: -1px;
        left: 0;
        height: 2px;
        background: var(--color-secondary);
        content: "";
      }
    }
  }

  @include mobile {
    .tabs {
      gap: var(--space-4);
      overflow-x: auto;
      scrollbar-width: none;

      &::-webkit-scrollbar {
        display: none;
      }
    }
  }
</style>
