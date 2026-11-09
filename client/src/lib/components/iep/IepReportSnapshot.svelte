<script lang="ts">
  import { IepEvidenceFormText, IepEvidenceText, IepReportText } from "#lib/constants/copy.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { IepReportSnapshot } from "#lib/validation/iep-report.ts";

  let { snapshot }: { snapshot: IepReportSnapshot } = $props();

  const goalText = $derived(new Map(snapshot.goals.map((goal) => [goal.goal_id, goal.goal_text])));
</script>

<section class="block" aria-labelledby="report-goals">
  <h2 id="report-goals">{IepReportText.GOALS}</h2>
  {#each snapshot.goals as goal (goal.goal_id)}
    <article class="card" aria-labelledby="report-goal-{goal.goal_id}">
      <h3 id="report-goal-{goal.goal_id}">{goal.goal_text}</h3>
      <dl>
        <div>
          <dt>{IepReportText.LATEST_SCORE}</dt>
          <dd>{goal.latest_score}{goal.status === "ACHIEVED" ? ` (${IepReportText.ACHIEVED})` : ""}</dd>
        </div>
        <div>
          <dt>{IepReportText.EVIDENCE_COUNT}</dt>
          <dd>{goal.evidence_count}</dd>
        </div>
      </dl>
    </article>
  {/each}
</section>

<section class="block" aria-labelledby="report-entries">
  <h2 id="report-entries">{IepReportText.ENTRIES}</h2>
  {#if snapshot.entries.length === 0}
    <p class="muted">{IepReportText.NO_ENTRIES}</p>
  {/if}
  {#each snapshot.entries as entry (entry.entry_id)}
    <article class="card" aria-labelledby="report-entry-{entry.entry_id}">
      <h3 id="report-entry-{entry.entry_id}">{shortDateLabel(entry.week_starting)}: {goalText.get(entry.goal_id)}</h3>
      <p class="score">
        <span class="muted">{IepEvidenceText.SCORE}:</span> <strong>{entry.score}</strong>
        {#if entry.achievement_confirmed}<span class="achieved">{IepEvidenceText.ACHIEVED}</span>{/if}
      </p>
      <dl>
        <div><dt>{IepEvidenceFormText.RESPONSE_LABEL}</dt><dd>{entry.response_outcome}</dd></div>
        <div><dt>{IepEvidenceFormText.STRENGTHS_LABEL}</dt><dd>{entry.strengths}</dd></div>
        <div><dt>{IepEvidenceFormText.SUPPORT_NEEDS_LABEL}</dt><dd>{entry.support_needs}</dd></div>
        <div><dt>{IepEvidenceFormText.HOME_SCHOOL_LABEL}</dt><dd>{entry.home_school_connection}</dd></div>
      </dl>
    </article>
  {/each}
</section>

<style lang="scss">
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
    overflow-wrap: anywhere;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .score {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    font-size: var(--text-sm);
  }

  .achieved {
    color: var(--color-success);
    font-weight: 600;
  }

  dl {
    display: grid;
    gap: var(--space-2);
    margin: 0;
  }

  dl div {
    display: grid;
    grid-template-columns: 11rem minmax(0, 1fr);
    gap: var(--space-3);

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    margin: 0;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
</style>
