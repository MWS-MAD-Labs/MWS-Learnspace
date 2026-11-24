<script lang="ts">
  import { IepProgramFieldText, IepWeekdayLabel, IepWeekdayShort } from "#lib/constants/copy.ts";
  import type { IepWeekday } from "#lib/constants/iep-program.ts";
  import { WEEKDAYS, daysLabel } from "#lib/utils/iep-program.ts";

  // The days a service is given on: seven buttons to press, and under them the days in words.
  type Props = { id: string; days: readonly IepWeekday[]; onchange: (days: IepWeekday[]) => void };

  let { id, days, onchange }: Props = $props();

  // The order of the week, whatever the order of the clicks.
  const toggle = (day: IepWeekday) => onchange(WEEKDAYS.filter((item) => (item === day ? !days.includes(day) : days.includes(item))));
</script>

<fieldset class="days">
  <legend>{IepProgramFieldText.DAYS}</legend>
  <div class="buttons" role="group" aria-label={IepProgramFieldText.DAYS} {id}>
    {#each WEEKDAYS as day (day)}
      <button type="button" class="day" class:on={days.includes(day)} aria-pressed={days.includes(day)} aria-label={IepWeekdayLabel[day]} onclick={() => toggle(day)}>{IepWeekdayShort[day]}</button>
    {/each}
  </div>
  <p class="words">{daysLabel(days)}</p>
</fieldset>

<style lang="scss">
  .days {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0;
    margin-bottom: var(--space-1);
    font-size: var(--text-sm);
    font-weight: 500;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .day {
    min-width: 3.25rem;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    cursor: pointer;

    &:hover {
      background: var(--color-surface-sunken);
    }

    &.on {
      border-color: var(--color-primary);
      background: var(--color-primary);
      color: var(--color-text-inverse);
      font-weight: 600;
    }

    &:focus-visible {
      outline: 2px solid var(--color-primary);
      outline-offset: 2px;
    }
  }

  .words {
    min-height: 1.25rem;
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
