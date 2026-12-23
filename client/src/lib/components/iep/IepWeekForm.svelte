<script lang="ts">
  import GoalTag from "./GoalTag.svelte";
  import { Button, Checkbox, PointsInput, Select, Textarea } from "#lib/components/ui/index.ts";
  import { IepEvidenceFormText, IepWeekFormText } from "#lib/constants/copy.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepWeekFormState } from "#lib/stores/iep-week-form.svelte.ts";
  import { FIELD_LIMIT, SCORES, WEEK_NOTES_LIMIT, canAchieve, entryErrors, scoreChoiceLabel } from "#lib/utils/iep-evidence.ts";

  // The writing of a week: one card per goal picked, with its score, strategy, response and Achieved, then the notes of the week.
  // `part` shows the goals or the notes, so each sits in its own numbered section of the page; the buttons come with the notes.
  let { state, part }: { state: IepWeekFormState; part: "goals" | "notes" } = $props();

  const options = SCORES.map((score) => ({ value: score, label: scoreChoiceLabel(score) }));
  const goals = $derived(state.evidence.goals.filter((goal) => state.forms[goal.id]));
</script>

{#if part === "goals"}
  <div class="cards">
    {#each goals as goal (goal.id)}
      {@const form = state.forms[goal.id]!}
      {@const errors = form.score === "" && form.response_outcome === "" ? {} : entryErrors(form)}
      <article class="card">
        <header><GoalTag number={goal.number} short={goal.short_goal_number} /><p class="text">{goal.goal_text}</p></header>
        <div class="row">
          <Select id="score-{goal.id}" label={IepEvidenceFormText.SCORE_LABEL} {options} value={form.score} onchange={(value) => (form.score = value)} error={errors.score} />
          <Checkbox id="achieved-{goal.id}" label={IepWeekFormText.ACHIEVED} checked={form.achieved && canAchieve(form.score)} disabled={!canAchieve(form.score)} onchange={(on) => (form.achieved = on)} />
        </div>
        <Textarea id="strategy-{goal.id}" label={IepEvidenceFormText.STRATEGY_LABEL} bind:value={form.strategy_support} maxlength={FIELD_LIMIT.strategy_support} rows={2} error={errors.strategy_support} />
        <Textarea id="response-{goal.id}" label={IepEvidenceFormText.RESPONSE_LABEL} bind:value={form.response_outcome} maxlength={FIELD_LIMIT.response_outcome} rows={3} error={errors.response_outcome} />
      </article>
    {/each}
  </div>
{:else}
  <div class="cards">
    <Textarea id="week-strengths" label={IepEvidenceFormText.STRENGTHS_LABEL} bind:value={state.notes.strengths} maxlength={WEEK_NOTES_LIMIT.strengths} rows={3} />
    <Textarea id="week-challenges" label={IepEvidenceFormText.CHALLENGES_LABEL} bind:value={state.notes.challenges} maxlength={WEEK_NOTES_LIMIT.challenges} rows={3} />
    <Textarea id="week-special" label={IepEvidenceFormText.SPECIAL_NOTE_LABEL} bind:value={state.notes.special_note} maxlength={WEEK_NOTES_LIMIT.special_note} rows={2} />
    <PointsInput id="week-home" label={IepEvidenceFormText.HOME_SCHOOL_LABEL} points={state.notes.home_school_points} pointMax={LIMITS.IEP_HOME_POINT_MAX} onchange={(points) => (state.notes.home_school_points = points)} />
    {#if state.evidence.last_week_of_month}
      <Textarea id="month-observation" label={IepWeekFormText.MONTH_OBSERVATION} bind:value={state.month.observation} maxlength={LIMITS.IEP_NARRATIVE_MAX} rows={5} />
      <PointsInput id="month-recommendations" label={IepWeekFormText.MONTH_RECOMMENDATIONS} points={state.month.recommendations} max={LIMITS.IEP_RECOMMENDATIONS_MAX} pointMax={LIMITS.IEP_RECOMMENDATION_MAX} onchange={(points) => (state.month.recommendations = points)} />
    {/if}
    {#if state.refusal}<p class="refusal" role="alert">{state.refusal}</p>{/if}
    <div class="footer">
      {#if state.hold}<p class="hold">{state.hold}</p>{/if}
      <Button label={IepWeekFormText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.working} disabled={!state.canSave} onclick={() => state.save()} />
      <Button label={IepWeekFormText.SUBMIT} disabled={!state.canSubmit} onclick={() => state.submit()} />
    </div>
  </div>
{/if}

<style lang="scss">
  .cards {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  header {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
  }

  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-4);
  }

  .footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-3);
  }

  .hold,
  .refusal {
    margin: 0 auto 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    color: var(--color-danger);
  }
</style>
