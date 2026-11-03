<script lang="ts">
  import { ToastType } from "#lib/constants/ui.ts";
  import { toast } from "#lib/stores/toast.svelte.ts";
</script>

<div class="toaster">
  {#each toast.items as item (item.id)}
    <button
      type="button"
      class="toast {item.type}"
      role={item.type === ToastType.ERROR ? "alert" : "status"}
      onclick={() => toast.dismiss(item.id)}
    >
      {item.message}
    </button>
  {/each}
</div>

<style lang="scss">
  .toaster {
    position: fixed;
    top: var(--space-4);
    right: var(--space-4);
    z-index: 100;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-width: min(26rem, calc(100vw - 2 * var(--space-4)));
  }

  // A white card with a small dot for the kind of message.
  .toast {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-md);
    color: var(--color-text);
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;

    &::before {
      content: "";
      flex-shrink: 0;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: var(--radius-full);
      background: var(--dot);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .success {
    --dot: var(--color-success);
  }

  .error {
    --dot: var(--color-danger-strong);
  }

  .info {
    --dot: var(--color-info);
  }
</style>
