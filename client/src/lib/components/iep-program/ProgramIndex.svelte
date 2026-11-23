<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { IepProgramText } from "#lib/constants/copy.ts";
  import { IEP_PROGRAM_SECTIONS } from "#lib/constants/iep-program.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { SECTION_SHORT, sectionFilled, sectionNumber } from "#lib/utils/iep-program.ts";

  // The sections of the IEP in a list that stays beside it: which hold something, and a jump to each.
  let { state }: { state: IepProgramState } = $props();
</script>

<nav class="index" aria-label={IepProgramText.INDEX}>
  <p class="title">{IepProgramText.INDEX}</p>
  <ol>
    {#each IEP_PROGRAM_SECTIONS as section (section)}
      <li>
        <a href="#program-{section}" class:editing={state.editing === section}>
          <span class="number">{sectionNumber(section)}</span>
          <span class="name">{SECTION_SHORT[section]}</span>
          <span class="mark" class:filled={sectionFilled(section, state.program!.content)}>
            {#if sectionFilled(section, state.program!.content)}<Check size={14} aria-label={IepProgramText.SAVED} />{/if}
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

    &.editing {
      background: var(--color-primary-soft);
      color: var(--color-primary);
      font-weight: 600;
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
