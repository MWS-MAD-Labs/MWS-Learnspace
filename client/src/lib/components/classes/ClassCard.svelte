<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";

  let { href, name, meta, duties = [] }: { href: string; name: string; meta: string; duties?: string[] } = $props();
</script>

<a {href} class="class-card">
  <span class="name">{name}</span>
  <span class="meta">{meta}</span>
  {#if duties.length > 0}
    <span class="duties">
      {#each duties as duty (duty)}
        <Badge label={duty} dot={false} />
      {/each}
    </span>
  {/if}
</a>

<style lang="scss">
  .class-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    box-shadow: var(--shadow-xs);
    color: var(--color-text);
    text-decoration: none;
    @include transition(background-color);

    &:hover {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .name {
    font-family: var(--font-heading);
    font-size: var(--text-md);
    font-weight: 600;
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .duties {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
