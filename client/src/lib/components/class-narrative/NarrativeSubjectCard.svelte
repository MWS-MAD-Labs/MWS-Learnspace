<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import NarrativeGroupEditor from "./NarrativeGroupEditor.svelte";
  import { Button, Card, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_PROBLEM_TEXT } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { nextLevel, partsOf } from "#lib/utils/class-narrative.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // One subject of the narrative: what it taught, and the groups with their words. Its own Save, for the teacher who writes it.
  let { state, subject }: { state: ClassNarrativeState; subject: NarrativeSubject } = $props();

  const draft = $derived(state.draft(subject.subject_id));
  const disabled = $derived(!subject.can_write);
  const problems = $derived(state.problems(subject.subject_id));
  const left = $derived(state.leftOut(subject.subject_id));
</script>

<Card>
  <section class="subject" aria-labelledby="narrative-{subject.subject_id}">
    <h2 id="narrative-{subject.subject_id}">{subject.subject_name}</h2>
    <Textarea id="narrative-focus-{subject.subject_id}" label={ClassNarrativeText.FOCUS} {disabled} rows={5} maxlength={LIMITS.REPORT_FOCUS_MAX} value={draft.focus} oninput={(value) => state.setFocus(subject.subject_id, value)} />
    {#each draft.groups as group (group.level)}
      <NarrativeGroupEditor {state} subjectId={subject.subject_id} {group} parts={partsOf(subject)} {disabled} usedLevels={draft.groups.map((row) => row.level)} />
    {/each}
    {#if left.length > 0 && !disabled}<p class="note">{ClassNarrativeText.LEFT_OUT}: {left.map((student) => student.full_name).join(", ")}</p>{/if}
    {#each problems as problem (problem)}<p class="note" role="alert">{NARRATIVE_PROBLEM_TEXT[problem]}</p>{/each}
    {#if !disabled}
      <div class="actions">
        <Button label={ClassNarrativeText.ADD_GROUP} icon={Plus} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={nextLevel(draft) === null} onclick={() => state.addGroup(subject.subject_id)} />
        <Button label={ClassNarrativeText.SAVE} loading={state.saving === subject.subject_id} disabled={!state.canSave(subject.subject_id)} onclick={() => void state.save(subject.subject_id)} />
      </div>
    {/if}
  </section>
</Card>

<style lang="scss">
  .subject {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
