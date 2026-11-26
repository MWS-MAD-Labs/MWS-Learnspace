<script lang="ts">
  import { appendInline, appendNarrative } from "#lib/utils/iep-narrative.ts";
  import IepNarrativeNames from "./IepNarrativeNames.svelte";
  import { studentFacts, narrativeValues } from "#lib/utils/iep-narrative-tokens.ts";
  import { reportPeriodLabel } from "#lib/utils/iep-report.ts";
  import IepNarrativeInsert from "./IepNarrativeInsert.svelte";
  import { ListPlus, Pencil, WandSparkles } from "@lucide/svelte";
  import LongPointsInput from "./LongPointsInput.svelte";
  import { Button, IconButton, PointList, Textarea } from "#lib/components/ui/index.ts";
  import { IepMonthSectionText, IepPrintText, IepReportText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonType, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

  // What the SE teacher makes of the month or the semester over the weekly reports it sums up: read by everyone, written by the one who may,
  // while the report has not gone to review.
  let { state }: { state: IepReportState } = $props();

  const report = $derived(state.report);
  const facts = $derived(report ? studentFacts(report, reportPeriodLabel(report.period_start, report.period_end)) : []);
  const values = $derived(report ? narrativeValues(report, reportPeriodLabel(report.period_start, report.period_end)) : undefined);
</script>

{#if state.editingNarrative}
  <form
    class="form"
    onsubmit={(event) => {
      event.preventDefault();
      void state.saveNarrative();
    }}
  >
    <div class="insert">
      <IepNarrativeInsert snapshot={report?.current.snapshot} {values} oninsert={(words) => (state.narrative = appendNarrative(state.narrative, words))} />
      <IepNarrativeNames {facts} oninsert={(name) => (state.narrative = appendInline(state.narrative, name))} />
      <IconButton label={IepMonthSectionText.DRAFT_FROM_WEEKS} icon={WandSparkles} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void state.draftObservation()} />
    </div>
    <Textarea id="report-narrative-text" label={IepReportText.NARRATIVE_LABEL} required rows={8} maxlength={state.maxNarrative} bind:value={state.narrative} />
    <div class="insert"><IconButton label={IepMonthSectionText.FILL_FROM_WEEKS} icon={ListPlus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => void state.fillRecommendations()} /></div>
    <LongPointsInput id="report-recommendations" label={IepMonthSectionText.RECOMMENDATIONS_LABEL} points={state.recommendations} pointMax={state.maxRecommendation} showTotal={false} plain onchange={(points) => (state.recommendations = points)} />
    <div class="actions">
      <Button label={IepWeeklySectionText.CANCEL} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} disabled={state.saving} onclick={() => state.cancelNarrative()} />
      <Button label={IepWeeklySectionText.SAVE} type={ButtonType.SUBMIT} size={ButtonSize.COMPACT} loading={state.saving} disabled={!state.canSaveNarrative} />
    </div>
  </form>
{:else}
  {#if state.savedNarrative.trim() !== ""}
    <p class="text">{state.savedNarrative}</p>
  {:else}
    <p class="muted">{IepReportText.NARRATIVE_EMPTY}</p>
  {/if}
  {#if state.savedRecommendations.length > 0}
    <h4>{IepMonthSectionText.RECOMMENDATIONS}</h4>
    <PointList points={state.savedRecommendations} />
  {/if}
  {#if report?.can_edit_narrative}
    <div class="actions">
      <IconButton label={IepPrintText.NARRATIVE_EDIT} icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => state.editNarrative()} />
    </div>
  {/if}
{/if}

<style lang="scss">
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .insert {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-1);
    align-self: flex-end;
  }

  h4 {
    margin: var(--space-2) 0 0;
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    gap: var(--space-2);
    justify-content: flex-end;
  }

  p {
    margin: 0;
  }

  .text {
    white-space: pre-line;
  }

  .muted {
    color: var(--color-text-muted);
  }
</style>
