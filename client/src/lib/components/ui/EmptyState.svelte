<script lang="ts">
  import type { Snippet } from "svelte";

  let { title, message, action }: { title: string; message?: string; action?: Snippet } = $props();
</script>

<div class="empty-state">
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

  .title {
    font-weight: 600;
  }

  .message {
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
