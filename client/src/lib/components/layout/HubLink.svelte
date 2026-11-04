<script lang="ts">
  import { House } from "@lucide/svelte";
  import { ButtonLabel } from "#lib/constants/copy.ts";

  let { homeUrl }: { homeUrl: string } = $props();
</script>

<!-- Leaves Learnspace for the Hub. The Hub session stays, so coming back needs no sign-in. -->
<a href={homeUrl} class="hub-link">
  <House size={16} aria-hidden="true" />
  <span>{ButtonLabel.BACK_TO_HUB}</span>
</a>

<style lang="scss">
  .hub-link {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-height: 2.25rem;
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
  }
</style>
