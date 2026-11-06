<script lang="ts">
  import { AlarmClock, CircleCheck, SearchX } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { EmptyStateVariant } from "#lib/constants/ui.ts";

  let { title, message, action, variant = EmptyStateVariant.DEFAULT }: { title: string; message?: string; action?: Snippet; variant?: EmptyStateVariant } = $props();
</script>

<div class="empty-state {variant}">
  {#if variant !== EmptyStateVariant.DEFAULT}
    <span class="icon" aria-hidden="true">
      {#if variant === EmptyStateVariant.FILTER}
        <SearchX size={22} />
      {:else if variant === EmptyStateVariant.SCHEDULE}
        <AlarmClock size={22} />
      {:else}
        <CircleCheck size={22} />
      {/if}
    </span>
  {/if}
  <p class="title">{title}</p>
  {#if message}
    <p class="message">{message}</p>
  {/if}
  {#if action}
    {@render action()}
  {/if}
</div>

<style lang="scss">
  .empty-state {
    display: grid;
    justify-items: center;
    gap: var(--space-2);
    padding: var(--space-8) var(--space-6);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-lg);
    text-align: center;
  }

  .icon {
    display: grid;
    width: 2.5rem;
    height: 2.5rem;
    place-items: center;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
  }

  .success .icon {
    color: var(--color-success);
  }

  .schedule .icon {
    background: var(--color-info-soft);
    color: var(--color-info);
  }

  .title {
    font-weight: 600;
  }

  .message {
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
