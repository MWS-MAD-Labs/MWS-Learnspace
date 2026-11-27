<script lang="ts">
  import { IepMonthSectionText } from "#lib/constants/copy.ts";
  import { StageLevel } from "#lib/utils/iep-week-panel.ts";
  import type { MonthPanelRow } from "#lib/utils/iep-month-panel.ts";
  import { monthLabelParts } from "#lib/utils/iep-sections.ts";

  // The months of the school year in a card beside the page of the month, as the card of weeks is beside the page of a week: the month
  // looked at is marked, and each says where its report stands.
  // A report of the class uses the same card for its months and its students: `title` names it, and `split` off keeps a name whole.
  type Props = { rows: readonly MonthPanelRow[]; selected: string; onselect: (month: string) => void; title?: string; split?: boolean };
  let { rows, selected, onselect, title = IepMonthSectionText.MONTHS, split = true }: Props = $props();
</script>

<aside class="rail" aria-label={title}>
  <h2>{title}</h2>
  <ul>
    {#each rows as row (row.month)}
      <li>
        <button type="button" class="month" class:selected={row.month === selected} aria-current={row.month === selected ? "true" : undefined} disabled={!row.hasPlan} title={row.title} aria-label={row.title} onclick={() => onselect(row.month)}>
          <span class="name">{split ? monthLabelParts(row.label).name : row.label}{#if split}<span class="year">{monthLabelParts(row.label).year}</span>{/if}</span>
          <span class="word">{row.word}</span>
          <span class="bar" aria-hidden="true" style="--n: {row.stages.length}">
            {#each row.stages as level, index (index)}
              <span class="stage" class:half={level === StageLevel.HALF} class:full={level === StageLevel.FULL}></span>
            {/each}
          </span>
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style lang="scss">
  .rail {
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
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .month {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 2px solid transparent;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover:not(:disabled) {
      border-color: var(--color-border-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &:disabled {
      color: var(--color-text-muted);
      cursor: not-allowed;
      background: none;
      border-style: dashed;
      border-color: var(--color-border-subtle);
    }

    &.selected {
      border-color: var(--color-surface-card);
      box-shadow: 0 0 0 2px var(--color-text);
    }
  }

  .name {
    font-weight: 600;
  }

  .year {
    margin-inline-start: var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }

  .word {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .bar {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    gap: 3px;
    margin-top: 2px;
  }

  .stage {
    height: 0.4rem;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, currentColor 22%, transparent);
    color: var(--color-primary);

    &.half {
      background: linear-gradient(90deg, currentColor 50%, color-mix(in srgb, currentColor 22%, transparent) 50%);
    }

    &.full {
      background: currentColor;
    }
  }

  .month:disabled .stage {
    display: none;
  }
</style>
