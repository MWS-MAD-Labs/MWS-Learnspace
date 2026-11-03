<script lang="ts">
  import { CircleAlert } from "@lucide/svelte";
  import { ButtonLabel, ErrorStateText } from "#lib/constants/copy.ts";
  import Button from "./Button.svelte";

  type Props = {
    title?: string;
    message?: string;
    onretry?: () => void;
    compact?: boolean;
    fullPage?: boolean;
  };

  let {
    title = ErrorStateText.LOAD_TITLE,
    message = ErrorStateText.LOAD_MESSAGE,
    onretry,
    compact = false,
    fullPage = false,
  }: Props = $props();
</script>

<section class="error-state" class:compact class:full-page={fullPage} role="alert">
  <span class="icon" aria-hidden="true"><CircleAlert size={20} /></span>
  <div class="copy">
    <h2>{title}</h2>
    <p>{message}</p>
  </div>
  {#if onretry}
    <Button label={ButtonLabel.TRY_AGAIN} onclick={onretry} />
  {/if}
</section>

<style lang="scss">
  .error-state {
    display: grid;
    justify-items: center;
    gap: var(--space-3);
    padding: var(--space-8) var(--space-6);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    text-align: center;

    &.compact {
      grid-template-columns: auto minmax(0, 1fr) auto;
      justify-items: start;
      padding: var(--space-4);
      text-align: left;
    }

    &.full-page {
      min-height: 100vh;
      place-content: center;
      border: none;
      border-radius: 0;
    }
  }

  .icon {
    display: inline-flex;
    color: var(--color-danger);
  }

  .copy {
    display: grid;
    gap: var(--space-1);
  }

  h2 {
    font-size: var(--text-lg);
    font-weight: 600;
  }

  p {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  @include mobile {
    .error-state.compact {
      grid-template-columns: auto minmax(0, 1fr);

      :global(.button) {
        grid-column: 1 / -1;
      }
    }
  }
</style>
