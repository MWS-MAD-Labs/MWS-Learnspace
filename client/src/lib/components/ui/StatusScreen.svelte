<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    title: string;
    message: string;
    eyebrow?: string;
    action?: Snippet;
  };

  let { title, message, eyebrow, action }: Props = $props();
</script>

<main class="status-screen">
  {#if eyebrow}
    <p class="eyebrow">{eyebrow}</p>
  {/if}
  <h1>{title}</h1>
  <p class="message">{message}</p>
  {#if action}
    {@render action()}
  {/if}
</main>

<style lang="scss">
  .status-screen {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: var(--space-3);
    min-height: 100vh;
    padding: var(--space-6);
    text-align: center;
  }

  .eyebrow {
    color: var(--color-text-muted);
    font-family: var(--font-heading);
    font-size: 3rem;
    font-weight: 600;
    line-height: 1;
  }

  .message {
    margin-bottom: var(--space-3);
    color: var(--color-text-muted);
  }
</style>
