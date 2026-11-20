<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { ClassText, InterventionActionText, InterventionDetailText, InterventionText } from "#lib/constants/copy.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import { MtssProgressMode } from "#lib/constants/mtss.ts";
  import { NEXT_STEP_TEXT, OUTCOME_TEXT, PAUSE_REASON_LABEL } from "#lib/utils/mtss-action.ts";
  import { CRITERION_LABEL, FREQUENCY_LABEL, OUTCOME_LABEL, OUTCOME_TONE, SIGNAL_LABEL, STATUS_LABEL, STATUS_TONE, TIER_LABEL, TIER_TONE, isOverdue } from "#lib/utils/mtss-intervention.ts";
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
    <dt>{InterventionDetailText.FOCUS_AREA}</dt>
    <dd>{intervention.focus_area.name}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.TIER}</dt>
    <dd><Badge label={TIER_LABEL[intervention.tier]} tone={TIER_TONE[intervention.tier]} /></dd>
  </div>
  <div>
    <dt>{InterventionDetailText.STATUS}</dt>
    <dd><Badge label={STATUS_LABEL[intervention.status]} tone={STATUS_TONE[intervention.status]} /></dd>
  </div>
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
    <dt>{InterventionDetailText.CHECK_INS_DONE}</dt>
    <dd>{intervention.check_ins_done}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.STARTED}</dt>
    <dd>{shortDateLabel(intervention.started_on)}</dd>
  </div>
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
  <div>
    <dt>{InterventionDetailText.STRATEGIES}</dt>
    <dd>
      {#each intervention.strategies as strategy (strategy.id)}
        <span class="line">{strategy.name}</span>
      {:else}
        {ClassText.EMPTY_VALUE}
      {/each}
    </dd>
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
  {#if intervention.safety}
    <div>
      <dt>{InterventionDetailText.SAFETY}</dt>
      <dd><Badge label={OUTCOME_LABEL[intervention.safety.outcome]} tone={OUTCOME_TONE[intervention.safety.outcome]} /></dd>
    </div>
  {/if}
</dl>

<style lang="scss">
  .facts {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    gap: var(--space-4) var(--space-6);
    margin: 0;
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
    margin: var(--space-1) 0 0;
  }

  .line {
    flex-basis: 100%;
  }
</style>
