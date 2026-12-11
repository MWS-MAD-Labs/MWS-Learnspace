<script lang="ts">
  import { Badge, DetailItem, DetailList } from "#lib/components/ui/index.ts";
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

<DetailList label={InterventionDetailText.FACTS}>
  <DetailItem label={InterventionDetailText.OWNER}>{intervention.owner.name}</DetailItem>
  <DetailItem label={InterventionDetailText.GOAL}>{intervention.goal.title}</DetailItem>
  <DetailItem label={InterventionDetailText.CRITERION}>{CRITERION_LABEL[intervention.criterion]}</DetailItem>
  <DetailItem label={InterventionDetailText.BASELINE}>{baseline || ClassText.EMPTY_VALUE}</DetailItem>
  <DetailItem label={InterventionDetailText.TARGET}>{target || ClassText.EMPTY_VALUE}</DetailItem>
  <DetailItem label={InterventionDetailText.FREQUENCY}>{FREQUENCY_LABEL[intervention.frequency]}</DetailItem>
  <DetailItem label={InterventionDetailText.GOAL_MET_AFTER}>{GOAL_MET_CHECK_INS[intervention.tier]} {GOAL_MET_CHECK_INS[intervention.tier] === 1 ? InterventionDetailText.GOAL_MET_UNIT_ONE : InterventionDetailText.GOAL_MET_UNIT}</DetailItem>
  <DetailItem label={InterventionDetailText.CHECK_INS_DONE}>{intervention.check_ins_done}</DetailItem>
  <DetailItem label={InterventionDetailText.DURATION}>{intervention.duration_weeks} {InterventionDetailText.DURATION_UNIT}</DetailItem>
  <DetailItem label={InterventionDetailText.STARTED}>{shortDateLabel(intervention.started_on)}</DetailItem>
  {#if intervention.resumed_on}
    <DetailItem label={InterventionActionText.RESUMED_ON}>{shortDateLabel(intervention.resumed_on)}</DetailItem>
  {/if}
  <DetailItem label={InterventionDetailText.REVIEW}>{shortDateLabel(intervention.review_on)}</DetailItem>
  <DetailItem label={InterventionDetailText.NEXT_CHECK_IN}>
      {#if intervention.next_check_in_due === null}
        {ClassText.EMPTY_VALUE}
      {:else}
        {shortDateLabel(intervention.next_check_in_due)}
        {#if isOverdue(intervention.next_check_in_due, today)}<Badge label={InterventionText.OVERDUE} tone={BadgeTone.DANGER} />{/if}
      {/if}
    </DetailItem>
  <DetailItem label={InterventionDetailText.CRITERION_MET}>{intervention.criterion_met ? InterventionDetailText.YES : InterventionDetailText.NO}</DetailItem>
  {#if intervention.pause_reason}
    <DetailItem label={InterventionActionText.PAUSE_REASON_LABEL}>{PAUSE_REASON_LABEL[intervention.pause_reason]}</DetailItem>
  {/if}
  {#if intervention.outcome}
    <DetailItem label={InterventionActionText.OUTCOME_LABEL}>{OUTCOME_TEXT[intervention.outcome]}</DetailItem>
  {/if}
  {#if intervention.next_step}
    <DetailItem label={InterventionActionText.NEXT_STEP_LABEL}>{NEXT_STEP_TEXT[intervention.next_step]}</DetailItem>
  {/if}
  {#if intervention.completed_at}
    <DetailItem label={InterventionActionText.ENDED_ON}>{shortDateLabel(intervention.completed_at.slice(0, 10))}</DetailItem>
  {/if}
</DetailList>
