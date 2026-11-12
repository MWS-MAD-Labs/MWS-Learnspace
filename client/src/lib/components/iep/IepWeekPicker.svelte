<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Badge, Button, IconButton, Select } from "#lib/components/ui/index.ts";
  import { IepPlanText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { PLAN_STATUS_TONE, planChipLabel, planChipTitle, type PlanMonth } from "#lib/utils/iep.ts";
  import type { IepPlanItem } from "#lib/validation/iep.ts";

  type Props = {
    months: PlanMonth[];
    // The month shown, and the weeks of it, oldest first.
    month: string;
    weeks: IepPlanItem[];
    selectedId: string | null;
    // True while another week than this one is looked at.
    away: boolean;
    onselect: (id: string) => void;
    onmonth: (month: string) => void;
    onthisweek: () => void;
  };

  let { months, month, weeks, selectedId, away, onselect, onmonth, onthisweek }: Props = $props();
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
    {#each weeks as plan (plan.id)}
      <li>
        <button type="button" class="week" class:selected={plan.id === selectedId} aria-current={plan.id === selectedId ? "true" : undefined} title={planChipTitle(plan)} aria-label={planChipTitle(plan)} onclick={() => onselect(plan.id)}>
          <Badge label={planChipLabel(plan)} tone={PLAN_STATUS_TONE[plan.plan_status]} />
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

    &:hover {
      border-color: var(--color-border-strong);
    }

    &.selected {
      border-width: 2px;
      border-color: var(--color-primary);
      font-weight: 600;
    }
  }
</style>
