<script lang="ts">
  import { untrack } from "svelte";
  import { page } from "$app/state";
  import { EmptyState, ErrorState, InlineLoader, Panel } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassOverviewText, ClassText, RecapText } from "#lib/constants/copy.ts";
  import { classAttendanceRoute } from "#lib/constants/routes.ts";
  import { PanelHeading } from "#lib/constants/ui.ts";
  import { ClassAttendanceCardState } from "#lib/stores/class-attendance-card.svelte.ts";
  import { MONTH_NAMES } from "#lib/utils/class-report.ts";
  import { rateChangeText } from "#lib/utils/recap-chart.ts";

  // The attendance of the class this month in two numbers, with the way to the full recap on the Attendance tab when the person has it.
  let { recapHref = true }: { recapHref?: boolean } = $props();
  const classId = $derived(page.params.id ?? "");
  const attendance = $derived(new ClassAttendanceCardState(classId));

  $effect(() => {
    const current = attendance;
    untrack(() => void current.load());
  });

  const monthName = (month: string) => MONTH_NAMES[Number(month.slice(5, 7)) - 1] ?? "";
  const card = $derived(attendance.card);
</script>

<Panel title={ClassOverviewText.ATTENDANCE} heading={PanelHeading.SECTION} meta={monthName(attendance.month)}>
  {#if attendance.status === LoadStatus.OK && card}
    {#if card.students === 0}
      <EmptyState title={RecapText.NO_STUDENTS} />
    {:else}
      <div class="figures">
        <div>
          <span class="label">{RecapText.CLASS_RATE}</span>
          <strong>{card.rate === null ? "-" : `${card.rate.toFixed(1)}%`}</strong>
          {#if card.change !== null}<span class="note">{rateChangeText(card.change, monthName(attendance.previousMonth))}</span>{/if}
        </div>
        <div>
          <span class="label">{ClassOverviewText.UNEXCUSED}</span>
          <strong>{card.unexcused}</strong>
          <span class="note">{ClassOverviewText.DAYS_THIS_MONTH}</span>
        </div>
      </div>
      {#if recapHref}<a class="more" href={classAttendanceRoute(classId)}>{ClassOverviewText.OPEN_ATTENDANCE}</a>{/if}
    {/if}
  {:else if attendance.status === LoadStatus.FORBIDDEN || attendance.status === LoadStatus.NOT_FOUND}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else if attendance.status === LoadStatus.INVALID}
    <EmptyState title={RecapText.NOT_STARTED} />
  {:else if attendance.status === LoadStatus.UNAVAILABLE}
    <ErrorState title={ClassOverviewText.FAILED} onretry={() => attendance.load()} />
  {:else}
    <InlineLoader label={RecapText.LOADING} />
  {/if}
</Panel>

<style lang="scss">
  .figures {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-4);

    div {
      display: flex;
      flex-direction: column;
      gap: var(--space-1);
    }
  }

  .label {
    color: var(--color-text-muted);
  }

  strong {
    font-size: 1.75rem;
    font-weight: 500;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }

  .note {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .more {
    align-self: flex-start;
    color: var(--color-primary);
    font-weight: 500;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
</style>
