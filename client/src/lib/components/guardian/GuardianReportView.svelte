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

  const sections = (goal: GuardianReport["report"]["goals"][number]) => [
    { title: GuardianText.PROGRESS, text: goal.progress },
    { title: GuardianText.STRENGTHS, text: goal.strengths },
    { title: GuardianText.SUPPORT_NEEDS, text: goal.support_needs },
    { title: GuardianText.HOME_SCHOOL, text: goal.home_school_connection },
  ];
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
        <dl>
          {#each sections(goal) as section (section.title)}
            {#if section.text}
              <div>
                <dt>{section.title}</dt>
                <dd>{section.text}</dd>
              </div>
            {/if}
          {/each}
        </dl>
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

  h2 {
    font-size: var(--text-md);
  }

  h3 {
    font-size: var(--text-md);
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

  dl {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
  }

  dt {
    font-weight: 600;
  }

  dd {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
