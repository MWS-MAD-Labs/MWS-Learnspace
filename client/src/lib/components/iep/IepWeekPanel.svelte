<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Button, IconButton } from "#lib/components/ui/index.ts";
  import { IepPlanText, IepWeekPanelText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { StageLevel, weekPanelRows } from "#lib/utils/iep-week-panel.ts";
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
    onselect: (start: string) => void;
    onmonth: (month: string) => void;
    onthisweek: () => void;
  };

  let { months, month, weeks, selected, away, onselect, onmonth, onthisweek }: Props = $props();
  const index = $derived(months.findIndex((item) => item.value === month));
  // "November" with the year under it, so the name stays on one line between the arrows.
  const monthLabel = $derived(months[index]?.label ?? "");
  const monthName = $derived(monthLabel.split(" ")[0] ?? "");
  const monthYear = $derived(monthLabel.split(" ")[1] ?? "");
  const rows = $derived(weekPanelRows(weeks));
</script>

<aside class="rail" aria-label={IepPlanText.SWITCH}>
  <h2>{IepWeekPanelText.TITLE}</h2>
  <div class="months">
    <IconButton label={IepPlanText.PREVIOUS_MONTH} icon={ChevronLeft} variant={ButtonVariant.GHOST} disabled={index <= 0} onclick={() => onmonth(months[index - 1]!.value)} />
    <p class="month" aria-live="polite" aria-label={monthLabel}><span class="name">{monthName}</span><span class="year">{monthYear}</span></p>
    <IconButton label={IepPlanText.NEXT_MONTH} icon={ChevronRight} variant={ButtonVariant.GHOST} disabled={index < 0 || index >= months.length - 1} onclick={() => onmonth(months[index + 1]!.value)} />
  </div>
  {#if away}<Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={onthisweek} />{/if}
  <ul class="weeks">
    {#each rows as row (row.start)}
      <li>
        <button
          type="button"
          class="week {row.progress}"
          class:selected={row.start === selected}
          aria-current={row.start === selected ? "true" : undefined}
          title={row.title}
          aria-label={row.title}
          disabled={row.planId === null}
          onclick={() => row.planId && onselect(row.start)}
        >
          <span class="top">
            <span class="name">{row.label}</span>
            <span class="word">{row.word}</span>
          </span>
          <span class="bar" aria-hidden="true">
            {#each row.stages as level, stage (stage)}
              <span class="stage" class:half={level === StageLevel.HALF} class:full={level === StageLevel.FULL}></span>
            {/each}
          </span>
        </button>
      </li>
    {/each}
  </ul>
  {#if months.length > 0}<p class="note" aria-hidden="true">{IepWeekPanelText.PLAN} / {IepWeekPanelText.EVIDENCE} / {IepWeekPanelText.REPORT}</p>{/if}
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
    display: flex;
    flex-direction: column;
    align-items: center;
    margin: 0;
    color: var(--color-primary);
    font-weight: 600;
    line-height: 1.2;
  }

  .month .year {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 400;
  }

  .weeks {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;

  }

  .week {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: 100%;
    padding: var(--space-2) var(--space-3);
    border: 2px solid transparent;
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
    color: var(--color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &.going {
      background: var(--color-primary-soft);
    }

    &.done {
      background: var(--color-primary);
      color: var(--color-text-inverse);
    }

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

    // The week looked at has a dark ring, which is seen on each of the three backgrounds.
    &.selected {
      border-color: var(--color-surface-card);
      box-shadow: 0 0 0 2px var(--color-text);
    }
  }

  .top {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .name {
    font-weight: 600;
  }

  .word {
    font-size: var(--text-xs);
    opacity: 0.85;
  }

  .bar {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 3px;
  }

  .stage {
    height: 0.4rem;
    border-radius: var(--radius-sm);
    background: color-mix(in srgb, currentColor 22%, transparent);

    &.half {
      background: linear-gradient(90deg, currentColor 50%, color-mix(in srgb, currentColor 22%, transparent) 50%);
    }

    &.full {
      background: currentColor;
    }
  }

  .week.going .stage.full,
  .week.going .stage.half {
    color: var(--color-primary);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-align: center;
  }
</style>
