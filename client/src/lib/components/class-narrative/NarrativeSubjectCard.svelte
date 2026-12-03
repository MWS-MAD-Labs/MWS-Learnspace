<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import NarrativeGroupEditor from "./NarrativeGroupEditor.svelte";
  import { Badge, Button, Card, IconButton, ListPopover, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_LEVEL_NAME, NARRATIVE_PROBLEM_TEXT, NarrativeKind, NarrativeProblem } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { freeLevels, partsOf } from "#lib/utils/class-narrative.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // One subject of the narrative: what it taught, and the groups with their words. Its own Save, for the teacher who writes it.
  let { state, subject }: { state: ClassNarrativeState; subject: NarrativeSubject } = $props();

  const draft = $derived(state.draft(subject.subject_id));
  const disabled = $derived(!subject.can_write);
  // A group with no student yet says what to do inside the group, not as a warning.
  const problems = $derived(state.problems(subject.subject_id).filter((problem) => problem !== NarrativeProblem.GROUP_WITHOUT_STUDENTS));
  const free = $derived(freeLevels(draft));
  const left = $derived(state.leftOut(subject.subject_id));
</script>

<Card>
  <section class="subject" aria-labelledby="narrative-{subject.subject_id}">
    <h2 id="narrative-{subject.subject_id}">{subject.subject_name}</h2>
    <Textarea id="narrative-focus-{subject.subject_id}" label={ClassNarrativeText.FOCUS} {disabled} rows={5} maxlength={LIMITS.REPORT_FOCUS_MAX} value={draft.focus} oninput={(value) => state.setFocus(subject.subject_id, value)} />
    {#if state.kind === NarrativeKind.MONTHLY}
      <div class="objectives">
        <h3>{ClassNarrativeText.OBJECTIVES}</h3>
        {#each draft.objectives as row, position (row.id)}
          <div class="objective">
            <Textarea id="narrative-objective-{row.id}" label="{ClassNarrativeText.OBJECTIVE} {position + 1}" {disabled} rows={2} maxlength={LIMITS.REPORT_OBJECTIVE_MAX} value={row.text} oninput={(value) => state.setObjective(subject.subject_id, row.id, value)} />
            {#if !disabled}<IconButton label="{ClassNarrativeText.REMOVE_OBJECTIVE} {position + 1}" icon={Trash2} variant={ButtonVariant.GHOST} onclick={() => state.removeObjective(subject.subject_id, row.id)} />{/if}
          </div>
        {/each}
        {#if draft.objectives.length === 0 && !disabled}<p class="note">{ClassNarrativeText.NO_OBJECTIVES}</p>{/if}
        {#if !disabled && draft.objectives.length < LIMITS.REPORT_OBJECTIVES_MAX}
          <div><Button label={ClassNarrativeText.ADD_OBJECTIVE} icon={Plus} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} onclick={() => state.addObjective(subject.subject_id)} /></div>
        {/if}
      </div>
    {/if}
    {#each draft.groups as group (group.level)}
      <NarrativeGroupEditor {state} subjectId={subject.subject_id} {group} parts={partsOf(subject, state.kind)} {disabled} />
    {/each}
    {#if draft.groups.length === 0 && !disabled}<p class="note">{ClassNarrativeText.NO_GROUPS}</p>{/if}
    {#if left.length > 0 && draft.groups.length > 0 && !disabled}
      <p class="note">
        {ClassNarrativeText.LEFT_OUT}
        <ListPopover id="narrative-left-{subject.subject_id}" label={String(left.length)} dialogLabel={ClassNarrativeText.LEFT_OUT} groups={[{ items: left.map((student) => ({ label: student.full_name })) }]} />
      </p>
    {/if}
    {#each problems as problem (problem)}<p class="note" role="alert">{NARRATIVE_PROBLEM_TEXT[problem]}</p>{/each}
    {#if !disabled}
      {#if free.length > 0}
        <div class="levels" role="group" aria-label={ClassNarrativeText.ADD_LEVEL}>
          {#each free as level (level)}
            <Button label="{ClassNarrativeText.ADD_LEVEL} Level {level}" title={NARRATIVE_LEVEL_NAME[level]} icon={Plus} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} onclick={() => state.addGroup(subject.subject_id, level)} />
          {/each}
        </div>
      {/if}
      <div class="footer">
        <div class="state">{#if subject.done}<Badge label={ClassNarrativeText.DONE} />{/if}</div>
        <div class="buttons">
          {#if state.canReopen(subject.subject_id)}<Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} onclick={() => void state.reopen(subject.subject_id)} />{/if}
          <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.saving === subject.subject_id} disabled={!state.canSave(subject.subject_id)} onclick={() => void state.save(subject.subject_id)} />
          <Button label={ClassNarrativeText.MARK_DONE} disabled={!state.canMarkDone(subject.subject_id)} onclick={() => void state.markDone(subject.subject_id)} />
        </div>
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

  .objectives {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .objective {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: start;
    gap: var(--space-2);
  }

  .levels {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-2);
    border: 1px dashed var(--color-border);
    border-radius: var(--radius-md);
  }

  .footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-left: auto;
  }
</style>
