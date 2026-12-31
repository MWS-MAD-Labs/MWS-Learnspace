<script lang="ts">
  import { AttentionDot } from "#lib/components/ui/index.ts";
  import type { NavItem } from "#lib/constants/navigation.ts";
  import { ShellText } from "#lib/constants/copy.ts";
  import { attention } from "#lib/stores/attention.svelte.ts";
  import { countLabel, showsDot, waitingCount } from "#lib/utils/attention.ts";

  // Folded to its icon, the item keeps its name for screen readers and as its tooltip.
  let { item, active, collapsed = false }: { item: NavItem; active: boolean; collapsed?: boolean } = $props();
  const waiting = $derived(waitingCount(item, attention.flags));
  // Folded there is no room for the number: it is in the name, and a dot marks the icon.
  const name = $derived(waiting > 0 ? `${item.label}, ${waiting} ${ShellText.WAITING}` : item.label);
</script>

<a href={item.href} class="nav-item" class:collapsed aria-current={active ? "page" : undefined} aria-label={collapsed || waiting > 0 ? name : undefined} title={collapsed ? name : undefined}>
  <span class="icon"><item.icon size={16} strokeWidth={1.5} aria-hidden="true" /></span>
  {#if !collapsed}<span class="text">{item.label}</span>{/if}
  {#if waiting > 0 && !collapsed}<span class="count" aria-hidden="true">{countLabel(waiting)}</span>
  {:else if waiting > 0 || showsDot(item, attention.flags)}<span class="end"><AttentionDot /></span>{/if}
</a>

<style lang="scss">
  .nav-item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.625rem;
    height: 2rem;
    padding: 0 var(--space-2);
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
      font-weight: 600;

      .icon {
        color: var(--color-primary);
      }
    }
  }

  .icon {
    display: inline-flex;
    flex: none;
    color: var(--color-text-muted);
  }

  .text {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .end {
    display: inline-flex;
  }

  .count {
    flex: none;
    min-width: 1.25rem;
    padding: 0 var(--space-1);
    border-radius: var(--radius-md);
    background: var(--color-danger-strong);
    color: var(--color-text-inverse);
    font-size: var(--text-xs);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.25rem;
    text-align: center;
  }

  .collapsed {
    justify-content: center;

    .end {
      position: absolute;
      top: var(--space-1);
      right: 0.375rem;
    }
  }
</style>
