<script lang="ts">
  import { goto } from "$app/navigation";
  import { ShellText } from "#lib/constants/copy.ts";
  import { activeTabHref, fitTabs } from "#lib/utils/tabs.ts";
  import ActionsMenu from "./ActionsMenu.svelte";

  type Tab = { label: string; href: string };

  // Link tabs that never scroll: the ones that do not fit go into More at the end, and the active tab stays in the row.
  let { label, tabs, current }: { label: string; tabs: readonly Tab[]; current: string } = $props();

  let available = $state(0);
  let widths = $state<number[]>([]);
  let moreWidth = $state(0);

  const active = $derived(activeTabHref(tabs, current));
  const shown = $derived(fitTabs(tabs.map((_, index) => widths[index] ?? 0), tabs.findIndex((tab) => tab.href === active), available, moreWidth));
  const hidden = $derived(tabs.filter((_, index) => !shown.includes(index)));
  const menuId = $derived(`more-tabs-${label.toLowerCase().replace(/\s+/g, "-")}`);
</script>

<nav class="tabs" aria-label={label} bind:clientWidth={available}>
  {#each tabs as tab, index (tab.href)}
    {#if shown.includes(index)}<a href={tab.href} class="tab" aria-current={tab.href === active ? "page" : undefined}>{tab.label}</a>{/if}
  {/each}
  {#if hidden.length > 0}
    <ActionsMenu id={menuId} label={ShellText.MORE_TABS_LABEL} text={ShellText.MORE_TABS} items={hidden.map((tab) => ({ label: tab.label, action: () => void goto(tab.href) }))} />
  {/if}
  <div class="measure" aria-hidden="true">
    {#each tabs as tab, index (tab.href)}<span class="tab" bind:offsetWidth={widths[index]}>{tab.label}</span>{/each}
    <span class="tab" bind:offsetWidth={moreWidth}>{ShellText.MORE_TABS}<span class="chevron"></span></span>
  </div>
</nav>

<style lang="scss">
  .tabs {
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    gap: var(--space-5);
    position: relative;
    align-items: flex-end;
    border-bottom: 1px solid var(--color-border-subtle);
  }

  // A copy of every tab, never seen, so the row knows how wide each one is.
  .measure {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    width: 0;
    height: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;

    > * {
      flex: none;
    }
  }

  .tab {
    position: relative;
    display: inline-flex;
    align-items: center;
    min-height: 2.5rem;
    padding: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 500;
    text-decoration: none;
    white-space: nowrap;
    @include transition(color);

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }

    .chevron {
      display: inline-block;
      width: 1.25rem;
    }

    &[aria-current="page"] {
      color: var(--color-text);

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
</style>
