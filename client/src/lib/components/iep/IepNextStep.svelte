<script lang="ts">
  import type { IepNextStep } from "#lib/utils/iep.ts";

  let { next }: { next: IepNextStep } = $props();
</script>

<p class="next" role="status">
  <span>{next.message}</span>
  {#if next.link}
    <a href={next.link.href}>{next.link.label}</a>
  {/if}
</p>

<style lang="scss">
  .next {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin: 0;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
    font-size: var(--text-sm);
  }

  a {
    color: var(--color-text);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
</style>
