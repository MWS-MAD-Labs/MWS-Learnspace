<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    title: string;
    subtitle?: string;
    // Small line above the title, such as a link back.
    eyebrow?: Snippet;
    action?: Snippet;
  };

  let { title, subtitle, eyebrow, action }: Props = $props();
</script>

<header class="page-header">
  <div class="text">
    {#if eyebrow}
      <div class="eyebrow">{@render eyebrow()}</div>
    {/if}
    <div class="title-row">
      <h1>{title}</h1>
      {#if action}
        <div class="action">{@render action()}</div>
      {/if}
    </div>
    <span class="rule" aria-hidden="true"></span>
    {#if subtitle}
      <p class="subtitle">{subtitle}</p>
    {/if}
  </div>
</header>

<style lang="scss">
  .page-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .text {
    display: flex;
    width: 100%;
    flex-direction: column;
    gap: var(--space-1);
  }

  .title-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .eyebrow {
    font-size: var(--text-sm);
  }

  h1 {
    font-size: var(--text-2xl);
  }

  .rule {
    width: 2.5rem;
    height: 3px;
    margin-top: var(--space-1);
    border-radius: var(--radius-sm);
    background: var(--color-secondary);
  }

  .subtitle {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
