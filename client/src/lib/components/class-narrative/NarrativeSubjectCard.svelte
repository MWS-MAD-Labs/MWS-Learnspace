<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import NarrativeEditorFrame from "./NarrativeEditorFrame.svelte";
  import NarrativeLevels from "./NarrativeLevels.svelte";
  import NarrativeObjectiveLevels from "./NarrativeObjectiveLevels.svelte";
  import { IconButton, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeKind, PERIOD_PARTS } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // One subject of the narrative: what it taught, and the groups with their words. Its own Save, for the teacher who writes it.
  let { state, subject, nav, aside }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet; aside?: Snippet } = $props();

  const draft = $derived(state.draft(subject.subject_id));
  // A subject marked as done is read only until it is reopened.
  const disabled = $derived(!subject.can_write || subject.done);
</script>

<NarrativeEditorFrame id="narrative-{subject.subject_id}" title={subject.subject_name} {state} unitKey={subject.subject_id} unit={subject} {nav} {aside}>
  <Textarea id="narrative-focus-{subject.subject_id}" label={ClassNarrativeText.FOCUS} {disabled} rows={5} maxlength={LIMITS.REPORT_FOCUS_MAX} value={draft.focus} oninput={(value) => state.setFocus(subject.subject_id, value)} />
  {#if state.kind === NarrativeKind.MONTHLY}
    <div class="objectives">
      <div class="objectives-head">
        <h3>{ClassNarrativeText.OBJECTIVES}</h3>
        {#if !disabled && draft.objectives.length < LIMITS.REPORT_OBJECTIVES_MAX}
          <IconButton label={ClassNarrativeText.ADD_OBJECTIVE} icon={Plus} variant={ButtonVariant.GHOST} onclick={() => state.addObjective(subject.subject_id)} />
        {/if}
      </div>
      {#each draft.objectives as row, position (row.id)}
        <div class="objective">
          <Textarea id="narrative-objective-{row.id}" label="{ClassNarrativeText.OBJECTIVE} {position + 1}" {disabled} rows={2} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} value={row.text} oninput={(value) => state.setObjective(subject.subject_id, row.id, value)} />
          {#if !disabled}<IconButton label="{ClassNarrativeText.REMOVE_OBJECTIVE} {position + 1}" icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => state.removeObjective(subject.subject_id, row.id)} />{/if}
        </div>
        <NarrativeObjectiveLevels {state} subjectId={subject.subject_id} {row} {disabled} scale={subject.scale} />
      {/each}
      {#if draft.objectives.length === 0 && !disabled}<p class="note">{ClassNarrativeText.NO_OBJECTIVES}</p>{:else if !disabled}<p class="note">{ClassNarrativeText.OBJECTIVE_START}</p>{/if}
    </div>
  {:else}
    <NarrativeLevels {state} subjectId={subject.subject_id} parts={PERIOD_PARTS} {disabled} />
  {/if}
</NarrativeEditorFrame>

<style lang="scss">
  h3 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .objectives {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .objectives-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .objective {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: start;
    gap: var(--space-2);
  }
</style>
