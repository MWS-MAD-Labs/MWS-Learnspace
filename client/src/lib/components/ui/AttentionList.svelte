<script module lang="ts">
  import type { BadgeTone } from "#lib/constants/ui.ts";

  // The people who need a look now, each a link with why, as badges and an optional detail beside each. One list for every Overview.
  export type AttentionItem = { id: string; name: string; href: string; reasons: { key: string; label: string; tone: BadgeTone; detail?: string | number }[] };
</script>

<script lang="ts">
  import Badge from "./Badge.svelte";

  let { items }: { items: readonly AttentionItem[] } = $props();
</script>

<ul class="items">
  {#each items as item (item.id)}
    <li class="item">
      <a href={item.href}>{item.name}</a>
      <span class="reasons">
        {#each item.reasons as reason (reason.key)}
          <span class="reason"><Badge label={reason.label} tone={reason.tone} />{#if reason.detail !== undefined}<span class="detail">{reason.detail}</span>{/if}</span>
        {/each}
      </span>
    </li>
  {/each}
</ul>

<style lang="scss">
  .items {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  // One row to a person, as the rows of a card: the name, then why, on one line where it fits.
  .item {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2) var(--space-3);
    align-items: center;
    min-height: 3rem;
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--color-border-subtle);

    &:last-child {
      border-bottom: 0;
    }
  }

  a {
    min-width: 10rem;
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  .reasons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }

  .reason {
    display: inline-flex;
    gap: var(--space-2);
    align-items: center;
  }

  .detail {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }
</style>
