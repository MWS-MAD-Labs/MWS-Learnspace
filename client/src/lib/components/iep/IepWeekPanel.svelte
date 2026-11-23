<script lang="ts">
  import { ChevronLeft, ChevronRight, PanelRightClose, PanelRightOpen } from "@lucide/svelte";
  import { Button, IconButton } from "#lib/components/ui/index.ts";
  import { IepPlanText, IepWeekPanelText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { weekRail } from "#lib/stores/week-rail.svelte.ts";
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
    onselect: (plan: string) => void;
    onmonth: (month: string) => void;
    onthisweek: () => void;
  };

  let { months, month, weeks, selected, away, onselect, onmonth, onthisweek }: Props = $props();
  const index = $derived(months.findIndex((item) => item.value === month));
  const monthLabel = $derived(months[index]?.label ?? "");
  const rows = $derived(weekPanelRows(weeks));
  const open = $derived(weekRail.open);
</script>

<aside class="rail" class:open aria-label={IepPlanText.SWITCH}>
  <header class="head">
    {#if open}<h2>{IepWeekPanelText.TITLE}</h2>{/if}
    <IconButton
      label={open ? IepWeekPanelText.CLOSE : IepWeekPanelText.OPEN}
      icon={open ? PanelRightClose : PanelRightOpen}
      variant={ButtonVariant.GHOST}
      expanded={open}
      onclick={() => weekRail.toggle()}
    />
  </header>
  {#if open}
    <div class="months">
      <IconButton label={IepPlanText.PREVIOUS_MONTH} icon={ChevronLeft} variant={ButtonVariant.GHOST} disabled={index <= 0} onclick={() => onmonth(months[index - 1]!.value)} />
      <p class="month" aria-live="polite">{monthLabel}</p>
      <IconButton label={IepPlanText.NEXT_MONTH} icon={ChevronRight} variant={ButtonVariant.GHOST} disabled={index < 0 || index >= months.length - 1} onclick={() => onmonth(months[index + 1]!.value)} />
    </div>
    {#if away}<Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={onthisweek} />{/if}
  {/if}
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
          onclick={() => row.planId && onselect(row.planId)}
        >
          {#if open}
            <span class="top">
              <span class="name">{row.label}</span>
              <span class="word">{row.word}</span>
            </span>
            <span class="bar" aria-hidden="true">
              {#each row.stages as level, stage (stage)}
                <span class="stage" class:half={level === StageLevel.HALF} class:full={level === StageLevel.FULL}></span>
              {/each}
            </span>
          {:else}
            <span class="number">{row.number}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if open && months.length > 0}<p class="note" aria-hidden="true">{IepWeekPanelText.PLAN} / {IepWeekPanelText.EVIDENCE} / {IepWeekPanelText.REPORT}</p>{/if}
</aside>

<style lang="scss">
  .rail {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 3.5rem;
    padding: var(--space-2);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-surface-card);
    font-size: var(--text-sm);

    &.open {
      width: 15rem;
      padding: var(--space-4);
    }

    @include mobile {
      width: 100%;

      &.open {
        width: 100%;
      }
    }
  }

  .head,
  .months {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .rail:not(.open) .head {
    justify-content: center;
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
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;

    @include mobile {
      .rail:not(.open) & {
        flex-direction: row;
        flex-wrap: wrap;
      }
    }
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

  .rail:not(.open) .week {
    align-items: center;
    padding: var(--space-2) 0;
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

  .number {
    font-weight: 700;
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
