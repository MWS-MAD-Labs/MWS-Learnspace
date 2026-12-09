<script lang="ts">
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { sectionStatus, type NarrativeSection } from "#lib/utils/class-narrative-sections.ts";

  // Every section of the narrative with where it stands (the dot) and who writes it: the way to open one.
  let { sections, active, onpick }: { sections: readonly NarrativeSection[]; active: string; onpick: (key: string) => void } = $props();
</script>

<nav aria-label={ClassNarrativeText.SECTIONS}>
  <ul>
    {#each sections as row (row.key)}
      {@const status = sectionStatus(row)}
      <li>
        <button type="button" class:active={row.key === active} aria-current={row.key === active ? "true" : undefined} onclick={() => onpick(row.key)}>
          <span class="line">
            <span class="name">{row.label}</span>
            {#if status}<span class="dot {status.tone}" role="img" title={status.label} aria-label={status.label}></span>{/if}
          </span>
          {#if row.writer}<span class="writer">{row.writer}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
</nav>

<style lang="scss">
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    @include transition(background-color);

    &:hover,
    &.active {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .line {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .name {
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .dot {
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: var(--color-border-strong);

    &.success {
      background: var(--color-success);
    }

    &.warning {
      background: var(--color-warning);
    }
  }

  .writer {
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
