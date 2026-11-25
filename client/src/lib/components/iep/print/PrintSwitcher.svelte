<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import type { BadgeTone } from "#lib/constants/ui.ts";

  // The other sheets of the same kind of the student, to move to without going back: the one that is open is marked.
  type Entry = { id: string; label: string; detail?: string; badge?: { label: string; tone: BadgeTone }; active: boolean };
  let { title, entries, onpick }: { title: string; entries: Entry[]; onpick: (id: string) => void } = $props();
</script>

<section class="switcher" aria-label={title}>
  <h2>{title}</h2>
  <ul>
    {#each entries as entry (entry.id)}
      <li>
        <button type="button" class="entry" class:active={entry.active} aria-current={entry.active ? "true" : undefined} onclick={() => onpick(entry.id)}>
          <span class="label">{entry.label}</span>
          {#if entry.detail}<span class="detail">{entry.detail}</span>{/if}
          {#if entry.badge}<Badge label={entry.badge.label} tone={entry.badge.tone} />{/if}
        </button>
      </li>
    {/each}
  </ul>
</section>

<style lang="scss">
  .switcher {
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

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .entry {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--space-1);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    text-align: left;
    cursor: pointer;

    &:hover {
      background: var(--color-primary-soft);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &.active {
      border-color: var(--color-primary);
      background: var(--color-primary-soft);
    }
  }

  .label {
    font-weight: 600;
  }

  .detail {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
