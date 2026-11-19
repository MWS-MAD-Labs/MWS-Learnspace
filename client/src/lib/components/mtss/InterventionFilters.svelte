<script lang="ts">
  import { Select } from "#lib/components/ui/index.ts";
  import { InterventionText } from "#lib/constants/copy.ts";
  import { ALL, MtssInterventionStatus, MtssTier } from "#lib/constants/mtss.ts";
  import type { MtssInterventionsState } from "#lib/stores/mtss-interventions.svelte.ts";
  import { STATUS_LABEL, TIERS, TIER_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { list }: { list: MtssInterventionsState } = $props();

  const areaOptions = $derived([{ value: ALL as string, label: InterventionText.ALL_AREAS }, ...list.focusAreas.map((area) => ({ value: area.id, label: area.name }))]);
  const tierOptions = [{ value: ALL, label: InterventionText.ALL_TIERS }, ...TIERS.map((tier) => ({ value: tier, label: TIER_LABEL[tier] }))];
  const statusOptions = [{ value: ALL, label: InterventionText.ALL_STATUSES }, ...Object.values(MtssInterventionStatus).map((status) => ({ value: status, label: STATUS_LABEL[status] }))];
</script>

<div class="bar">
  <Select id="interventions-area" label={InterventionText.FILTER_AREA} options={areaOptions} value={list.areaFilter} onchange={(value) => list.setArea(value)} />
  <Select id="interventions-tier" label={InterventionText.FILTER_TIER} options={tierOptions} value={list.tierFilter} onchange={(value) => list.setTier(value as MtssTier | typeof ALL)} />
  <Select id="interventions-status" label={InterventionText.FILTER_STATUS} options={statusOptions} value={list.statusFilter} onchange={(value) => list.setStatus(value as MtssInterventionStatus | typeof ALL)} />
</div>

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }
</style>
