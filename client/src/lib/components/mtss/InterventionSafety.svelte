<script lang="ts">
  import { Badge } from "#lib/components/ui/index.ts";
  import { ClassText, InterventionDetailText, InterventionStepText } from "#lib/constants/copy.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { OUTCOME_LABEL, OUTCOME_MEANING, OUTCOME_TONE } from "#lib/utils/mtss-intervention.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
  import type { MtssIntervention } from "#lib/validation/mtss.ts";

  let { safety }: { safety: NonNullable<MtssIntervention["safety"]> } = $props();
</script>

<dl class="facts">
  <div>
    <dt>{InterventionStepText.OUTCOME_LABEL}</dt>
    <dd>
      <Badge label={OUTCOME_LABEL[safety.outcome]} tone={OUTCOME_TONE[safety.outcome]} />
      <span class="muted">{OUTCOME_MEANING[safety.outcome]}</span>
    </dd>
  </div>
  <div>
    <dt>{InterventionDetailText.SAFETY_DONE}</dt>
    <dd>{formatSchoolDateTime(safety.completed_at, SCHOOL_TIME_ZONE)}</dd>
  </div>
  <div>
    <dt>{InterventionDetailText.SAFETY_REFERENCE}</dt>
    <dd>{safety.pathway_reference ?? ClassText.EMPTY_VALUE}</dd>
  </div>
</dl>

<style lang="scss">
  .facts {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
  }

  .facts > div {
    display: grid;
    grid-template-columns: 10rem minmax(0, 1fr);
    gap: var(--space-3);
    align-items: baseline;
  }

  dt,
  .muted {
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
</style>
