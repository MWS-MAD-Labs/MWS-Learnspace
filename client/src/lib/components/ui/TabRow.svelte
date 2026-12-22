<script lang="ts">
  import { Button, Tabs } from "./index.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { BarAction } from "#lib/stores/tab-bar.svelte.ts";

  // The row of tabs of a page and, at the right, the buttons the page below puts there (Send); under each other on a narrow screen.
  // Tabs alone are not shown: a row with one tab says nothing. The row is not shown at all with neither tabs nor buttons.
  type Props = { label: string; tabs: readonly { label: string; href: string; locked?: boolean; title?: string }[]; current: string; actions?: readonly BarAction[] };
  let { label, tabs, current, actions = [] }: Props = $props();
</script>

{#if tabs.length > 1 || actions.length > 0}
  <div class="tabrow">
    {#if tabs.length > 1}<Tabs {label} {tabs} {current} />{/if}
    {#if actions.length > 0}
      <div class="bar">
        {#each actions as action (action.key)}
          <Button label={action.label} size={ButtonSize.COMPACT} variant={action.plain ? ButtonVariant.LINK : action.primary ? ButtonVariant.DEFAULT : ButtonVariant.OUTLINE} loading={action.loading} disabled={action.disabled} title={action.title} onclick={action.run} />
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style lang="scss">
  .tabrow {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);

    :global(.tabs) {
      flex: 1 1 0;
      border-bottom: none;
    }
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
    margin-inline-start: auto;
  }

  @include mobile {
    .tabrow {
      flex-wrap: wrap;

      :global(.tabs) {
        flex-basis: 100%;
      }
    }
  }
</style>
