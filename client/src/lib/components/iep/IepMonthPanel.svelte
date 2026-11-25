<script lang="ts">
  import { IepMonthSectionText } from "#lib/constants/copy.ts";
  import type { MonthRow } from "#lib/utils/iep-running.ts";
  import { monthStateWord } from "#lib/utils/iep-month-panel.ts";
  import { monthLabelParts } from "#lib/utils/iep-sections.ts";

  // The months of the school year in a card beside the page of the month, as the card of weeks is beside the page of a week: the month
  // looked at is marked, and each says where its report stands.
  type Props = { rows: readonly MonthRow[]; selected: string; hasPlan: (month: string) => boolean; onselect: (month: string) => void };
  let { rows, selected, hasPlan, onselect }: Props = $props();
</script>

<aside class="rail" aria-label={IepMonthSectionText.MONTHS}>
  <h2>{IepMonthSectionText.MONTHS}</h2>
  <ul>
    {#each rows as row (row.month)}
      <li>
        <button type="button" class="month" class:selected={row.month === selected} aria-current={row.month === selected ? "true" : undefined} disabled={!hasPlan(row.month)} title={hasPlan(row.month) ? row.label : `${row.label}. ${IepMonthSectionText.NO_PLAN}`} onclick={() => onselect(row.month)}>
          <span class="name">{monthLabelParts(row.label).name}<span class="year">{monthLabelParts(row.label).year}</span></span>
          <span class="word">{monthStateWord(row.item)}</span>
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
</style>
