<script lang="ts">
  import { Button, Dialog, Select } from "#lib/components/ui/index.ts";
  import { IepReportFormText, IepStepText, IepTabLabel } from "#lib/constants/copy.ts";
  import type { IepReportType } from "#lib/constants/iep.ts";
  import { iepEvidenceRoute } from "#lib/constants/routes.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepReportsState } from "#lib/stores/iep-reports.svelte.ts";
  import { REPORT_TYPE_LABEL } from "#lib/utils/iep-report.ts";

  let { state, ongenerate }: { state: IepReportsState; ongenerate: () => void } = $props();

  const typeOptions = $derived(state.typeOptions.map((type) => ({ value: type, label: REPORT_TYPE_LABEL[type] })));
</script>

<Dialog id="iep-report-generate" title={IepReportFormText.GENERATE_TITLE} open={state.generating} onclose={() => state.closeGenerate()}>
  <form
    id="iep-report-generate-fields"
    class="fields"
    onsubmit={(event) => {
      event.preventDefault();
      ongenerate();
    }}
  >
    <Select id="iep-report-type" label={IepReportFormText.TYPE_LABEL} options={typeOptions} value={state.type} onchange={(value: IepReportType) => state.setType(value)} />
    {#if state.periods.length > 0}
      <Select id="iep-report-period" label={IepReportFormText.PERIOD_LABEL} options={state.periods} value={state.period} onchange={(value) => state.setPeriod(value)} />
    {:else if state.noEvidence}
      <p class="hint">{IepStepText.NO_PERIOD_WITH_EVIDENCE} <a href={iepEvidenceRoute(state.studentId)}>{IepTabLabel.EVIDENCE}</a></p>
    {:else if state.allTaken}
      <p class="hint">{IepStepText.ALL_PERIODS_TAKEN}</p>
    {:else}
      <p class="hint">{state.mondays === null ? IepReportFormText.NO_PERIODS : IepStepText.NO_PERIOD_OF_TYPE}</p>
    {/if}
    {#if state.refusal}
      <p class="refusal" role="alert">{state.refusal}</p>
    {/if}
  </form>
  {#snippet footer()}
    <Button label={IepReportFormText.CLOSE} variant={ButtonVariant.GHOST} onclick={() => state.closeGenerate()} />
    <Button label={IepReportFormText.GENERATE_CONFIRM} type={ButtonType.SUBMIT} form="iep-report-generate-fields" disabled={!state.canGenerate} loading={state.saving} />
  {/snippet}
</Dialog>

<style lang="scss">
  .fields {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .hint {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .refusal {
    margin: 0;
    color: var(--color-danger);
    font-size: var(--text-sm);
  }
</style>
