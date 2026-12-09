<script lang="ts">
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { sectionStatus, type NarrativeSection } from "#lib/utils/class-narrative-sections.ts";

  // Every section of the narrative with where it stands (the dot) and who writes it: the way to open one.
  let { sections, active, onpick }: { sections: readonly NarrativeSection[]; active: string; onpick: (key: string) => void } = $props();
</script>

<nav aria-label={ClassNarrativeText.SECTIONS}>
  <ul>
    {#each sections as row, index (row.key)}
      {@const status = sectionStatus(row)}
      {#if row.group && row.group !== sections[index - 1]?.group}<li class="group">{row.group}</li>{/if}
      {#if !row.group && sections[index - 1]?.group}<li class="group">{ClassNarrativeText.SUBJECTS}</li>{/if}
      <li>
        <button type="button" class:active={row.key === active} aria-current={row.key === active ? "true" : undefined} title={row.hint} onclick={() => onpick(row.key)}>
          <span class="line">
            <span class="dot {status.tone}" role="img" title={status.label} aria-label={status.label}></span>
            <span class="name">{row.label}</span>
            {#if row.count !== undefined}<span class="count">{row.count}</span>{/if}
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
    gap: var(--space-3);
  }

  .group {
    padding: var(--space-4) var(--space-3) var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;

    &:first-child {
      padding-top: 0;
    }
  }

  .count {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .name {
    flex: 1;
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
    padding-left: calc(0.5rem + var(--space-3));
    overflow: hidden;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
