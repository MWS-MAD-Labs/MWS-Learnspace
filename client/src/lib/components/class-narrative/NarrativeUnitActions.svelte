<script lang="ts">
  import { Button } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  // What the writer of a subject or of the summary may do with it: Save and Mark as Done while it is written, Reopen once it is done.
  let { state, unitKey, unit, doneLabel, saveLevel }: { state: ClassNarrativeState; unitKey: string; unit: { done: boolean; can_write: boolean; can_reopen: boolean }; doneLabel: string; saveLevel?: number | null } = $props();

  const saveProblem = $derived(unitKey === SUMMARY_KEY && saveLevel != null ? state.summaryLevelProblem(saveLevel) : null);
</script>

{#if unit.can_write || unit.can_reopen}
  {#if unit.done}
    <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={!state.canReopen(unitKey)} onclick={() => void state.reopen(unitKey)} />
  {:else}
    <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.saving === unitKey} disabled={!state.canSave(unitKey, saveLevel)} title={saveProblem ?? undefined} onclick={() => void state.save(unitKey, saveLevel)} />
    <Button label={ClassNarrativeText.DONE} title={state.hasOpenRevision(unitKey) ? "Resolve all requested revisions before marking this section as done." : doneLabel} disabled={!state.canMarkDone(unitKey)} onclick={() => void state.markDone(unitKey)} />
  {/if}
{/if}
