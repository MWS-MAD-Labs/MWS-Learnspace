<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { ClassText, InterventionActionText, InterventionDetailText, InterventionText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { MtssProgressMode } from "#lib/constants/mtss.ts";
  import { GOAL_MET_CHECK_INS } from "#lib/utils/mtss-plan.ts";
  import { NEXT_STEP_TEXT, OUTCOME_TEXT, PAUSE_REASON_LABEL } from "#lib/utils/mtss-action.ts";
  import { CRITERION_LABEL, FREQUENCY_LABEL, SIGNAL_LABEL, isOverdue } from "#lib/utils/mtss-intervention.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { MtssIntervention } from "#lib/validation/mtss.ts";

  let { intervention, today }: { intervention: MtssIntervention; today: string } = $props();

  const unit = $derived(intervention.goal.unit ? ` ${intervention.goal.unit}` : "");
  const baseline = $derived(
    intervention.goal.mode === MtssProgressMode.QUANTITATIVE ? (intervention.baseline.value === null ? "" : `${intervention.baseline.value}${unit}`) : intervention.baseline.signal ? SIGNAL_LABEL[intervention.baseline.signal] : "",
  );
  const target = $derived(intervention.target_value === null ? "" : `${intervention.target_value}${unit}`);
</script>

<dl class="facts" aria-label={InterventionDetailText.FACTS}>
  <div>
    <dt>{InterventionDetailText.OWNER}</dt>
    <dd>{intervention.owner.name}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.GOAL}</dt>
    <dd>{intervention.goal.title}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.CRITERION}</dt>
    <dd>{CRITERION_LABEL[intervention.criterion]}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.BASELINE}</dt>
    <dd>{baseline || ClassText.EMPTY_VALUE}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.TARGET}</dt>
    <dd>{target || ClassText.EMPTY_VALUE}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.FREQUENCY}</dt>
    <dd>{FREQUENCY_LABEL[intervention.frequency]}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.GOAL_MET_AFTER}</dt>
    <dd>{GOAL_MET_CHECK_INS[intervention.tier]} {GOAL_MET_CHECK_INS[intervention.tier] === 1 ? InterventionDetailText.GOAL_MET_UNIT_ONE : InterventionDetailText.GOAL_MET_UNIT}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.CHECK_INS_DONE}</dt>
    <dd>{intervention.check_ins_done}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.DURATION}</dt>
    <dd>{intervention.duration_weeks} {InterventionDetailText.DURATION_UNIT}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.STARTED}</dt>
    <dd>{shortDateLabel(intervention.started_on)}</dd>
  </div>
  {#if intervention.resumed_on}
    <div>
      <dt>{InterventionActionText.RESUMED_ON}</dt>
      <dd>{shortDateLabel(intervention.resumed_on)}</dd>
    </div>
  {/if}
  <div>
    <dt>{InterventionDetailText.REVIEW}</dt>
    <dd>{shortDateLabel(intervention.review_on)}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.NEXT_CHECK_IN}</dt>
    <dd>
      {#if intervention.next_check_in_due === null}
        {ClassText.EMPTY_VALUE}
      {:else}
        {shortDateLabel(intervention.next_check_in_due)}
        {#if isOverdue(intervention.next_check_in_due, today)}<Badge label={InterventionText.OVERDUE} tone={BadgeTone.DANGER} />{/if}
      {/if}
    </dd>
  </div>
  <div>
    <dt>{InterventionDetailText.CRITERION_MET}</dt>
    <dd>{intervention.criterion_met ? InterventionDetailText.YES : InterventionDetailText.NO}</dd>
  </div>
  {#if intervention.pause_reason}
    <div>
      <dt>{InterventionActionText.PAUSE_REASON_LABEL}</dt>
      <dd>{PAUSE_REASON_LABEL[intervention.pause_reason]}</dd>
    </div>
  {/if}
  {#if intervention.outcome}
    <div>
      <dt>{InterventionActionText.OUTCOME_LABEL}</dt>
      <dd>{OUTCOME_TEXT[intervention.outcome]}</dd>
    </div>
  {/if}
  {#if intervention.next_step}
    <div>
      <dt>{InterventionActionText.NEXT_STEP_LABEL}</dt>
      <dd>{NEXT_STEP_TEXT[intervention.next_step]}</dd>
    </div>
  {/if}
  {#if intervention.completed_at}
    <div>
      <dt>{InterventionActionText.ENDED_ON}</dt>
      <dd>{shortDateLabel(intervention.completed_at.slice(0, 10))}</dd>
    </div>
  {/if}
</dl>

<style lang="scss">
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(24rem, 100%), 1fr));
    gap: var(--space-2) var(--space-8);
    margin: 0;
  }

  .facts > div {
    display: grid;
    grid-template-columns: 10rem minmax(0, 1fr);
    gap: var(--space-3);
    align-items: baseline;
  }

  dt {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  dd {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    margin: 0;
    color: var(--color-primary);
    font-size: var(--text-sm);
  }

  .line {
    flex-basis: 100%;
  }
</style>
