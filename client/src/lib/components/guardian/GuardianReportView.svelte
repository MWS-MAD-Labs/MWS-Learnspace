<script lang="ts">
  import { Badge, Button, Card } from "#lib/components/ui/index.ts";
  import { GuardianText } from "#lib/constants/copy.ts";
  import { GuardianGoalStatus } from "#lib/constants/guardian.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { GuardianReportState } from "#lib/stores/guardian-report.svelte.ts";
  import { reportPeriodLabel, reportSubtitle, reportTitle } from "#lib/utils/iep-report.ts";
  import { formatSchoolDateTime, shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
  import type { GuardianReport } from "#lib/validation/guardian.ts";

  let { state, report }: { state: GuardianReportState; report: GuardianReport } = $props();

  // What helps, what the family can do, and what is going well, side by side. A point the school left empty is not shown.
  const points = (goal: GuardianReport["report"]["goals"][number]) =>
    [
      { title: GuardianText.STRENGTHS, text: goal.strengths },
      { title: GuardianText.SUPPORT_NEEDS, text: goal.support_needs },
      { title: GuardianText.HOME_SCHOOL, text: goal.home_school_connection },
    ].filter((point) => point.text.trim() !== "");
</script>

<div class="view">
  <header class="head">
    <h1>{report.student.full_name}</h1>
    <p class="muted" title={reportPeriodLabel(report.report_type, report.period_start, report.period_end)}>{reportTitle(report.report_type)}, {reportSubtitle(report.report_type, report.period_start, report.period_end)}</p>
    <p class="muted" title={formatSchoolDateTime(report.published_at, SCHOOL_TIME_ZONE)}>{GuardianText.PUBLISHED} {shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(report.published_at)))}</p>
  </header>

  {#if !report.is_current}
    <p class="warning" role="status">{GuardianText.REPLACED}</p>
  {/if}

  <h2>{GuardianText.GOALS}</h2>
  <p class="muted">{GuardianText.GOALS_INTRO}</p>
  {#each report.report.goals as goal (goal.goal_id)}
    <Card>
      <article class="goal">
        <header class="goal-head">
          <h3>{goal.goal_text}</h3>
          <Badge label={goal.status === GuardianGoalStatus.ACHIEVED ? GuardianText.GOAL_ACHIEVED : GuardianText.GOAL_ACTIVE} tone={goal.status === GuardianGoalStatus.ACHIEVED ? BadgeTone.SUCCESS : BadgeTone.INFO} />
        </header>
        <p class="muted">{GuardianText.BASED_ON} {goal.weeks_of_evidence} {goal.weeks_of_evidence === 1 ? GuardianText.WEEK_NOTES_ONE : GuardianText.WEEK_NOTES_MANY}</p>
        <div class="story">
          <p class="label">{GuardianText.PROGRESS}</p>
          <p class="narrative">{goal.progress}</p>
        </div>
        <ul class="points">
          {#each points(goal) as point (point.title)}
            <li>
              <p class="label">{point.title}</p>
              <p class="text">{point.text}</p>
            </li>
          {/each}
        </ul>
      </article>
    </Card>
  {/each}

  {#if report.acknowledged_at}
    <p class="muted" role="status">{GuardianText.READ_ON} {formatSchoolDateTime(report.acknowledged_at, SCHOOL_TIME_ZONE)}.</p>
  {:else if report.is_current}
    <div><Button label={GuardianText.MARK_AS_READ} loading={state.saving} onclick={() => state.markAsRead()} /></div>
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
  .muted {
    margin: 0;
  }

  h1 {
    font-size: var(--text-xl);
  }

  h2 {
    font-size: var(--text-lg);
  }

  h3 {
    font-size: var(--text-md);
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .head {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .warning {
    margin: 0;
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
  }

  .goal {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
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
    gap: var(--space-1);
    max-width: 48rem;
  }

  .label {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .narrative {
    margin: 0;
    font-size: var(--text-md);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .points {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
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
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border-subtle);
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
