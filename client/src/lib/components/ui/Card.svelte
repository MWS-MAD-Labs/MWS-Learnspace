<script lang="ts">
  import type { Snippet } from "svelte";

  let { header, children, footer }: { header?: Snippet; children: Snippet; footer?: Snippet } = $props();
</script>

<section class="card">
  {#if header}
    <header class="header">{@render header()}</header>
  {/if}
  <div class="body">{@render children()}</div>
  {#if footer}
    <footer class="footer">{@render footer()}</footer>
  {/if}
</section>

<style lang="scss">
  .card {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-xs);
  }

  .header,
  .body,
  .footer {
    padding: var(--space-6);
  }

  .header {
    border-bottom: 1px solid var(--color-border-subtle);
  }

  .footer {
    display: flex;
    justify-content: flex-end;
    gap: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
