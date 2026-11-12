<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Badge, Button, IconButton } from "#lib/components/ui/index.ts";
  import { IepPlanText } from "#lib/constants/copy.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { PLAN_STATUS_TONE, planChipLabel, planChipTitle, type WeekWindow } from "#lib/utils/iep.ts";
  import type { IepPlanItem } from "#lib/validation/iep.ts";

  type Props = {
    window: WeekWindow<IepPlanItem>;
    selectedId: string | null;
    // True while another week than this one is looked at.
    away: boolean;
    onselect: (id: string) => void;
    onpage: (page: number) => void;
    onthisweek: () => void;
  };

  let { window: view, selectedId, away, onselect, onpage, onthisweek }: Props = $props();
</script>

<div class="strip" role="group" aria-label={IepPlanText.SWITCH}>
  <IconButton label={IepPlanText.EARLIER} icon={ChevronLeft} disabled={view.page <= 0} onclick={() => onpage(view.page - 1)} />
  <ul class="weeks">
    {#each view.items as plan (plan.id)}
      <li>
        <button type="button" class="week" class:selected={plan.id === selectedId} aria-current={plan.id === selectedId ? "true" : undefined} title={planChipTitle(plan)} aria-label={planChipTitle(plan)} onclick={() => onselect(plan.id)}>
          <Badge label={planChipLabel(plan)} tone={PLAN_STATUS_TONE[plan.plan_status]} />
        </button>
      </li>
    {/each}
  </ul>
  <IconButton label={IepPlanText.LATER} icon={ChevronRight} disabled={view.page >= view.pages - 1} onclick={() => onpage(view.page + 1)} />
  {#if away}
    <Button label={IepPlanText.THIS_WEEK} variant={ButtonVariant.GHOST} onclick={onthisweek} />
  {/if}
</div>

<style lang="scss">
  .strip {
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
