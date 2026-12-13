<script lang="ts">
  import type { Snippet } from "svelte";
  import NarrativeEditorFrame from "./NarrativeEditorFrame.svelte";
  import NarrativeLevels from "./NarrativeLevels.svelte";
  import NarrativeObjectiveSheet from "./NarrativeObjectiveSheet.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import { Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeKind, PERIOD_PARTS } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // One subject of the narrative. A month: the grid of its objectives, with the level of each student. A Mid Semester or Semester activity: what it
  // taught and the groups with their words. Its own Save, for the teacher who writes it.
  let { state, subject, nav, aside }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet; aside?: Snippet } = $props();

  const draft = $derived(state.draft(subject.subject_id));
  // A subject marked as done is read only until it is reopened.
  const disabled = $derived(!subject.can_write || subject.done);
</script>

{#if state.kind === NarrativeKind.MONTHLY}
  <NarrativeObjectiveSheet {state} {subject} {nav} />
{:else}
  <NarrativeEditorFrame id="narrative-{subject.subject_id}" title={subject.subject_name} {state} unitKey={subject.subject_id} unit={subject} {nav} {aside}>
    <NarrativeRevisionNotice narrativeState={state} subjectId={subject.subject_id} canResolve={subject.can_write} text={draft.focus} textAreaId="narrative-focus-{subject.subject_id}" />
    <Textarea id="narrative-focus-{subject.subject_id}" label={ClassNarrativeText.FOCUS} {disabled} autoGrow normalizeParagraphPaste rows={3} maxlength={LIMITS.REPORT_FOCUS_MAX} value={draft.focus} oninput={(value) => state.setFocus(subject.subject_id, value)} />
    <NarrativeLevels {state} subjectId={subject.subject_id} parts={PERIOD_PARTS} {disabled} />
  </NarrativeEditorFrame>
{/if}
