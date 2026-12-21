<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, type HomeroomSummarySection } from "#lib/constants/class-narrative.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  // What the writer of a subject or of the summary may do with it: Save and Mark as Done while it is written, Reopen once it is done.
  let { state, unitKey, unit, doneLabel, saveLevel, summarySection }: { state: ClassNarrativeState; unitKey: string; unit: { done: boolean; can_write: boolean; can_reopen: boolean }; doneLabel: string; saveLevel?: number | null; summarySection?: HomeroomSummarySection } = $props();

  const saveProblem = $derived(state.pagedLevels(unitKey) && saveLevel != null ? state.summaryLevelProblem(saveLevel, unitKey) : null);
</script>

{#if unit.can_write || unit.can_reopen}
  {#if unit.done}
    <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={!state.canReopen(unitKey, summarySection)} onclick={() => void state.reopen(unitKey, summarySection)} />
  {:else}
    <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.saving === unitKey} disabled={!state.canSave(unitKey, saveLevel, summarySection)} title={saveProblem ?? undefined} onclick={() => void state.save(unitKey, saveLevel, summarySection)} />
    <Button label={ClassNarrativeText.DONE} title={state.hasOpenRevision(unitKey, summarySection) ? "Resolve all requested revisions before marking this section as done." : doneLabel} disabled={!state.canMarkDone(unitKey, summarySection)} onclick={() => void state.markDone(unitKey, summarySection)} />
  {/if}
{/if}
