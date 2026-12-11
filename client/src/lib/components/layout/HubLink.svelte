<script lang="ts">
  import { House } from "@lucide/svelte";
  import { ButtonLabel } from "#lib/constants/copy.ts";

  let { homeUrl, collapsed = false }: { homeUrl: string; collapsed?: boolean } = $props();
</script>

<!-- Leaves Learnspace for the Hub. The Hub session stays, so coming back needs no sign-in. -->
<a href={homeUrl} class="hub-link" class:collapsed aria-label={collapsed ? ButtonLabel.BACK_TO_HUB : undefined} title={collapsed ? ButtonLabel.BACK_TO_HUB : undefined}>
  <span class="icon"><House size={16} strokeWidth={1.5} aria-hidden="true" /></span>
  {#if !collapsed}<span>{ButtonLabel.BACK_TO_HUB}</span>{/if}
</a>

<style lang="scss">
  .hub-link {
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
  }

  .icon {
    display: inline-flex;
    color: var(--color-text-muted);
  }

  .collapsed {
    justify-content: center;
  }
</style>
