<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Badge, Button, IconButton, Select } from "#lib/components/ui/index.ts";
  import { IepPlanText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant } from "#lib/constants/ui.ts";
  import { PLAN_STATUS_TONE, pickerChipLabel, pickerChipTitle, type PickerWeek, type PlanMonth } from "#lib/utils/iep.ts";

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
</script>

<div class="picker" role="group" aria-label={IepPlanText.SWITCH}>
  <div class="months">
    <IconButton label={IepPlanText.PREVIOUS_MONTH} icon={ChevronLeft} disabled={index <= 0} onclick={() => onmonth(months[index - 1]!.value)} />
    <Select id="iep-plan-month" label={IepPlanText.MONTH} hideLabel options={months} value={month} onchange={onmonth} />
    <IconButton label={IepPlanText.NEXT_MONTH} icon={ChevronRight} disabled={index < 0 || index >= months.length - 1} onclick={() => onmonth(months[index + 1]!.value)} />
    {#if away}
      <Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={onthisweek} />
    {/if}
  </div>
  <ul class="weeks">
    {#each weeks as week (week.start)}
      <li>
        <button
          type="button"
          class="week"
          class:selected={week.start === selected}
          aria-current={week.start === selected ? "true" : undefined}
          title={pickerChipTitle(week)}
          aria-label={pickerChipTitle(week)}
          disabled={week.plan === null}
          onclick={() => week.plan && onselect(week.plan.id)}
        >
          <Badge label={pickerChipLabel(week)} tone={week.plan ? PLAN_STATUS_TONE[week.plan.plan_status] : BadgeTone.NEUTRAL} />
        </button>
      </li>
    {/each}
  </ul>
</div>

<style lang="scss">
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .months {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .weeks {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .week {
    min-height: 2.25rem;
    padding: 0 var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-text);
    cursor: pointer;

    &:hover:not(:disabled) {
      border-color: var(--color-border-strong);
    }

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    &.selected {
      border-width: 2px;
      border-color: var(--color-primary);
      font-weight: 600;
    }
  }
</style>
