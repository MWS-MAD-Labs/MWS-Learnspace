<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import type { BadgeTone } from "#lib/constants/ui.ts";

  // What a sheet is, in a card beside it: a label and its value for each fact, the status as a badge.
  type Fact = { label: string; value?: string; badge?: { label: string; tone: BadgeTone } };
  let { title, facts }: { title: string; facts: Fact[] } = $props();
</script>

<aside class="facts" aria-label={title}>
  <h2>{title}</h2>
  <dl>
    {#each facts as fact (fact.label)}
      <div>
        <dt>{fact.label}</dt>
        <dd>{#if fact.badge}<Badge label={fact.badge.label} tone={fact.badge.tone} />{:else}{fact.value}{/if}</dd>
      </div>
    {/each}
  </dl>
</aside>

<style lang="scss">
  .facts {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  dl {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
