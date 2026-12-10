<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";

  // What the writer of a subject or of the summary may do with it: Save and Mark as Done while it is written, Reopen once it is done.
  let { state, unitKey, unit, doneLabel }: { state: ClassNarrativeState; unitKey: string; unit: { done: boolean; can_write: boolean; can_reopen: boolean }; doneLabel: string } = $props();
</script>

{#if unit.done}<Badge label={ClassNarrativeText.DONE} />{/if}
{#if unit.can_write || unit.can_reopen}
  {#if unit.done}
    <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={!state.canReopen(unitKey)} onclick={() => void state.reopen(unitKey)} />
  {:else}
    <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.saving === unitKey} disabled={!state.canSave(unitKey)} onclick={() => void state.save(unitKey)} />
    <Button label={ClassNarrativeText.DONE} title={doneLabel} disabled={!state.canMarkDone(unitKey)} onclick={() => void state.markDone(unitKey)} />
  {/if}
{/if}
