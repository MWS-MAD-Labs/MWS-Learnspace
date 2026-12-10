<script lang="ts">
  import { StatRow } from "#lib/components/ui/index.ts";
  import { InterventionText } from "#lib/constants/copy.ts";
  import { MtssInterventionStatus } from "#lib/constants/mtss.ts";
  import type { MtssInterventionsState } from "#lib/stores/mtss-interventions.svelte.ts";
  import { STATUS_LABEL } from "#lib/utils/mtss-intervention.ts";

  let { list }: { list: MtssInterventionsState } = $props();

  const stats = $derived(
    list.counts ? Object.values(MtssInterventionStatus).map((status) => ({ label: STATUS_LABEL[status], value: String(list.counts![status]) })) : [],
  );
</script>

{#if list.counts}
  <StatRow label={InterventionText.STATS} {stats} />
{/if}
