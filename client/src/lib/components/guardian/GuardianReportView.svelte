<script lang="ts">
  import { Badge, Button, Card, PointList } from "#lib/components/ui/index.ts";
  import { goto } from "$app/navigation";
  import { GuardianPrintText, GuardianText } from "#lib/constants/copy.ts";
  import { guardianReportPrintRoute } from "#lib/constants/routes.ts";
  import { GuardianGoalStatus } from "#lib/constants/guardian.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { BadgeTone, ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { GuardianReportState } from "#lib/stores/guardian-report.svelte.ts";
  import { incompleteNote } from "#lib/utils/guardian.ts";
  import { firstPoint, restPoints } from "#lib/utils/points.ts";
  import { reportPeriodLabel, reportPeriodShort, reportTitle } from "#lib/utils/iep-report.ts";
  import { formatSchoolDateTime, shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";

  // `preview` is the staff looking at what guardians will read: nothing to mark as read.
  let { state, report, preview = false }: { state?: GuardianReportState; report: GuardianReport; preview?: boolean } = $props();

  const note = $derived(incompleteNote(report.report));
  // Strengths, what helps, and what to do at home, side by side, each with a colour of its own. A point left empty is not shown.
  const points = $derived(
    [
      { id: "strengths", title: GuardianText.STRENGTHS, text: report.report.strengths },
      { id: "helps", title: GuardianText.SUPPORT_NEEDS, text: report.report.challenges },
    ].filter((point) => point.text.trim() !== ""),
  );
</script>

<div class="view">
  <header class="head">
    <h1>{report.student.full_name}</h1>
    <p class="chips">
      <span class="chip">{reportTitle(report.report_type)}</span>
      <span class="chip" title={reportPeriodLabel(report.period_start, report.period_end)}>{reportPeriodShort(report.period_start, report.period_end)}</span>
    </p>
    {#if note}<p class="shared">{note}</p>{/if}
    <p class="shared" title={formatSchoolDateTime(report.published_at, SCHOOL_TIME_ZONE)}>{GuardianText.PUBLISHED} {shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(report.published_at)))}</p>
    {#if !preview}
      <div class="pdf"><Button label={GuardianPrintText.SAVE_PDF} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => goto(guardianReportPrintRoute(report.id))} /></div>
    {/if}
  </header>

  {#if !report.is_current}
    <p class="warning" role="status">{GuardianText.REPLACED}</p>
  {/if}

  <div class="intro">
    <h2>{GuardianText.GOALS}</h2>
    <p class="muted">{GuardianText.GOALS_INTRO}</p>
  </div>
  {#each report.report.goals as goal (goal.goal_id)}
    <Card>
      <article class="goal">
        <header class="goal-head">
          <div class="goal-title">
            <h3>{firstPoint(goal.goal_text)}</h3>
            <PointList points={restPoints(goal.goal_text)} />
          </div>
          <Badge label={goal.status === GuardianGoalStatus.ACHIEVED ? GuardianText.GOAL_ACHIEVED : GuardianText.GOAL_ACTIVE} tone={goal.status === GuardianGoalStatus.ACHIEVED ? BadgeTone.ACCENT : BadgeTone.INFO} />
        </header>
        <p class="muted">{GuardianText.BASED_ON} {goal.weeks_of_evidence} {goal.weeks_of_evidence === 1 ? GuardianText.WEEK_NOTES_ONE : GuardianText.WEEK_NOTES_MANY}</p>
        <div class="story">
          <p class="label">{GuardianText.PROGRESS}</p>
          <p class="narrative">{goal.progress}</p>
        </div>
      </article>
    </Card>
  {/each}

  {#if points.length > 0 || report.report.home_school_points.length > 0}
    <Card>
      <ul class="points">
        {#each points as point (point.id)}
          <li class={point.id}>
            <p class="label">{point.title}</p>
            <p class="text">{point.text}</p>
          </li>
        {/each}
        {#if report.report.home_school_points.length > 0}
          <li class="home">
            <p class="label">{GuardianText.HOME_SCHOOL}</p>
            <PointList points={report.report.home_school_points} />
          </li>
        {/if}
      </ul>
    </Card>
  {/if}

  {#if preview}
    <!-- Nothing to mark as read while the staff look. -->
  {:else if report.acknowledged_at}
    <p class="read" role="status">{GuardianText.READ_ON} {formatSchoolDateTime(report.acknowledged_at, SCHOOL_TIME_ZONE)}.</p>
  {:else if report.is_current}
    <div class="mark"><Button label={GuardianText.MARK_AS_READ} loading={state?.saving ?? false} onclick={() => state?.markAsRead()} /></div>
  {/if}
</div>

<style lang="scss">
  .view {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h1,
  h2,
  h3,
  .muted,
  .shared,
  .chips {
    margin: 0;
  }

  .pdf {
    align-self: flex-start;
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-5, var(--space-4));
    border-radius: var(--radius-lg);
    background: var(--color-primary-soft);

    &::before {
      width: 2.5rem;
      height: 3px;
      border-radius: var(--radius-sm);
      background: var(--color-secondary);
      content: "";
    }
  }

  h1 {
    font-size: var(--text-2xl);
    line-height: 1.2;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .chip {
    padding: var(--space-1) var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
    color: var(--color-primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .shared {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  h2 {
    font-size: var(--text-lg);
  }

  h3 {
    font-size: var(--text-md);
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .warning {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .goal-title {
    display: flex;
    flex: 1 1 12rem;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }

  .goal-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .story {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border-left: 3px solid var(--color-primary);
    border-radius: var(--radius-md);
    background: var(--color-surface-sunken);
  }

  .label {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 700;
  }

  .story .label {
    color: var(--color-primary);
  }

  .narrative {
    margin: 0;
    font-size: var(--text-lg);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .points {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .points li {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
  }

  .strengths {
    background: var(--color-success-soft);
  }

  .helps {
    background: var(--color-warning-soft);
  }

  .home {
    background: var(--color-info-soft);
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .read {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .mark {
    display: flex;
    justify-content: flex-start;

    @include mobile {
      :global(button) {
        width: 100%;
      }
    }
  }
</style>
