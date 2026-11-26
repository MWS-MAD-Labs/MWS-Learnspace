<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { IepJourneyText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { READY_MONTHS_SHOWN, readyMonths } from "#lib/utils/iep-months.ts";
  import type { IepPlanItem } from "#lib/validation/iep.ts";

  // The months whose plan is ready, as cards that lead to the first week of the month on the page the person was on: the newest first, a few at
  // a time with the rest behind Show All, so many months do not crowd the page.
  // Moving to a month reads its plan again, so it is asked of the page (`onpick`) and the address follows it; the link is kept for the ones who open it in a tab.
  let { plans, route, exceptId, onpick }: { plans: readonly IepPlanItem[]; route: string; exceptId?: string; onpick?: (week: string) => void } = $props();

  let all = $state(false);
  const months = $derived(readyMonths(plans, route, exceptId));
  const shown = $derived(all ? months : months.slice(0, READY_MONTHS_SHOWN));
</script>

{#if months.length > 0}
  <nav class="months" aria-label={IepJourneyText.OTHER_MONTHS}>
    <p class="label">{IepJourneyText.OTHER_MONTHS} <span class="count">{months.length}</span></p>
    <ul id="iep-ready-months">
      {#each shown as month (month.id)}
        <li>
          <a
            class="month"
            href={month.href}
            onclick={(event) => {
              if (!onpick || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              onpick(month.week);
            }}
          >
            <span class="name">{month.name} <span class="year">{month.year}</span></span>
          </a>
        </li>
      {/each}
    </ul>
    {#if months.length > READY_MONTHS_SHOWN}
      <div class="more">
        <Button
          label={all ? IepJourneyText.SHOW_FEWER : `${IepJourneyText.SHOW_ALL} (${months.length})`}
          variant={ButtonVariant.GHOST}
          size={ButtonSize.COMPACT}
          expanded={all}
          controls="iep-ready-months"
          onclick={() => (all = !all)}
        />
      </div>
    {/if}
  </nav>
{/if}

<style lang="scss">
  .months {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .label {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .count {
    margin-inline-start: var(--space-1);
    font-weight: 400;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .month {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    height: 100%;
    padding: var(--space-3) var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-lg);
    background: var(--color-primary-soft);
    color: var(--color-primary);
    text-decoration: none;
    @include transition(border-color, background-color);

    &:hover {
      border-color: var(--color-primary);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .name {
    font-weight: 600;
  }

  .year {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 400;
  }

  .more {
    display: flex;
    justify-content: center;
  }
</style>
