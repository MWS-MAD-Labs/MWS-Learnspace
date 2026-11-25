<script lang="ts">
  import { appendNarrative } from "#lib/utils/iep-narrative.ts";
  import IepNarrativeInsert from "./IepNarrativeInsert.svelte";
  import { Button, Textarea } from "#lib/components/ui/index.ts";
  import { IepPrintText, IepReportText, IepWeeklySectionText } from "#lib/constants/copy.ts";
  import { ButtonSize, ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepReportState } from "#lib/stores/iep-report.svelte.ts";

  // What the SE teacher makes of the month or the semester over the weekly reports it sums up: read by everyone, written by the one who may,
  // while the report has not gone to review.
  let { state }: { state: IepReportState } = $props();

  const report = $derived(state.report);
</script>

{#if state.editingNarrative}
  <form
    class="form"
    onsubmit={(event) => {
      event.preventDefault();
      void state.saveNarrative();
    }}
  >
    <div class="insert"><IepNarrativeInsert snapshot={report?.current.snapshot} oninsert={(words) => (state.narrative = appendNarrative(state.narrative, words))} /></div>
    <Textarea id="report-narrative-text" label={IepReportText.NARRATIVE_LABEL} required rows={8} maxlength={state.maxNarrative} bind:value={state.narrative} />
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
  {#if report?.can_edit_narrative}
    <div class="actions">
      <Button label={IepPrintText.NARRATIVE_EDIT} size={ButtonSize.COMPACT} onclick={() => state.editNarrative()} />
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
    align-self: flex-start;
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
