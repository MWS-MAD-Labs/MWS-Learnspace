<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Button, IconButton } from "#lib/components/ui/index.ts";
  import { IepPlanText, IepWeekPanelText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { weekPanelRows } from "#lib/utils/iep-week-panel.ts";
  import type { PickerWeek, PlanMonth } from "#lib/utils/iep.ts";

  type Props = {
    months: PlanMonth[];
    // The month shown, and the weeks of it, oldest first.
    month: string;
    weeks: PickerWeek[];
    // The first day of the week looked at.
    selected: string | null;
    // True while another week than this one is looked at.
    away: boolean;
    onselect: (plan: string) => void;
    onmonth: (month: string) => void;
    onthisweek: () => void;
  };

  let { months, month, weeks, selected, away, onselect, onmonth, onthisweek }: Props = $props();
  const index = $derived(months.findIndex((item) => item.value === month));
  const monthLabel = $derived(months[index]?.label ?? "");
  const rows = $derived(weekPanelRows(weeks));
</script>

<aside class="panel" aria-label={IepPlanText.SWITCH}>
  <header class="head">
    <h2>{IepWeekPanelText.TITLE}</h2>
    {#if away}<Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={onthisweek} />{/if}
  </header>
  <div class="months">
    <IconButton label={IepPlanText.PREVIOUS_MONTH} icon={ChevronLeft} variant={ButtonVariant.GHOST} disabled={index <= 0} onclick={() => onmonth(months[index - 1]!.value)} />
    <p class="month" aria-live="polite">{monthLabel}</p>
    <IconButton label={IepPlanText.NEXT_MONTH} icon={ChevronRight} variant={ButtonVariant.GHOST} disabled={index < 0 || index >= months.length - 1} onclick={() => onmonth(months[index + 1]!.value)} />
  </div>
  <ul class="weeks">
    {#each rows as row (row.start)}
      <li>
        <button
          type="button"
          class="week"
          class:selected={row.start === selected}
          class:empty={row.planId === null}
          aria-current={row.start === selected ? "true" : undefined}
          title={row.title}
          aria-label={row.title}
          disabled={row.planId === null}
          onclick={() => row.planId && onselect(row.planId)}
        >
          <span class="name">{row.label}</span>
          {#each row.lines as line (line)}
            <span class="line">{line}</span>
          {/each}
        </button>
      </li>
    {/each}
  </ul>
</aside>

<style lang="scss">
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    font-size: var(--text-sm);
  }

  .head,
  .months {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  h2 {
    margin: 0;
    font-size: var(--text-base);
  }

  .month {
    margin: 0;
    color: var(--color-primary);
    font-weight: 600;
  }

  .weeks {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .week {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 1px solid transparent;
    border-inline-start: 3px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: none;
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: var(--color-accent);
    }

    &:focus-visible {
      @include focus-ring;
    }

    &:disabled {
      color: var(--color-text-muted);
      cursor: not-allowed;
    }

    &.selected {
      border-inline-start-color: var(--color-primary);
      background: var(--color-primary-soft);
    }
  }

  .name {
    color: var(--color-primary);
    font-weight: 600;
  }

  .empty .name {
    color: var(--color-text-muted);
  }

  .line {
    color: var(--color-text-muted);
  }
</style>
