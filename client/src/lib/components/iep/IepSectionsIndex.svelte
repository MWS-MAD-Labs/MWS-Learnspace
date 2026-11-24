<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import type { SectionItem } from "#lib/stores/iep-design.svelte.ts";

  // The sections of a document in a list that stays beside it: which hold something, and a jump to each. The same card for the IEP of the
  // semester, the week and the month.
  let { sections }: { sections: readonly SectionItem[] } = $props();
</script>

<nav class="index" aria-label={IepProgramText.INDEX}>
  <p class="title">{IepProgramText.INDEX}</p>
  <ol>
    {#each sections as section (section.id)}
      <li>
        <a href="#{section.id}">
          <span class="number">{section.number}</span>
          <span class="name">{section.label}</span>
          <span class="mark" class:filled={section.filled}>
            {#if section.filled}<Check size={14} aria-label={IepProgramText.SAVED} />{/if}
          </span>
        </a>
      </li>
    {/each}
  </ol>
</nav>

<style lang="scss">
  .index {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  .title {
    margin: 0;
    font-weight: 600;
  }

  ol {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: grid;
    grid-template-columns: 1.25rem 1fr 1rem;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2);
    border-radius: var(--radius-sm);
    color: var(--color-text);
    text-decoration: none;

    &:hover {
      background: var(--color-surface-sunken);
    }
  }

  .number {
    color: var(--color-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .mark {
    display: inline-flex;
    justify-content: center;
    color: var(--color-success);

    &:not(.filled)::after {
      content: "";
      width: 0.4rem;
      height: 0.4rem;
      border-radius: var(--radius-sm);
      background: var(--color-border-subtle);
    }
  }
</style>
