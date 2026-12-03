<script lang="ts">
  import { Pencil, Plus, Undo2 } from "@lucide/svelte";
  import { Button, Card, Dialog, IconButton, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeKind, NARRATIVE_PART_LABEL, NarrativePart } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { isEditableNarrative, needsSubject, partCountLabel } from "#lib/utils/class-narrative-edits.ts";

  // The parts written for one student only, read by the editor with the narrative. The form is a dialog; the list stays for reading once the narrative is with the editor or approved.
  let { state, edits }: { state: ClassNarrativeState; edits: ClassNarrativeEditsState } = $props();

  const permissions = $derived(session.user?.permissions ?? []);
  // Written while the narrative is a draft or sent back; the editor holds it, and once approved it is closed.
  const open = $derived(isEditableNarrative(state.narrative?.status));
  const writes = $derived(permissions.includes(Permission.REPORT_WRITE) && open);
  const resets = $derived(open && (writes || permissions.includes(Permission.REPORT_MANAGE)));
  const students = $derived([{ value: "", label: "" }, ...state.students.map((row) => ({ value: row.id, label: row.full_name }))]);
  const subjects = $derived([{ value: "", label: "" }, ...edits.subjects.filter((row) => row.can_write).map((row) => ({ value: row.subject_id, label: row.subject_name }))]);
  const parts = $derived([{ value: "", label: "" }, ...edits.partOptions]);
  const withSubject = $derived(edits.field === "" || needsSubject(edits.kind, edits.field));
  const max = $derived(edits.field === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);
</script>

<Card>
  <section class="edits" aria-labelledby="narrative-edits">
    <div class="head">
      <h2 id="narrative-edits">{ClassNarrativeText.EDITS_LIST}</h2>
      {#if writes}<Button label={ClassNarrativeText.EDIT_WRITE} icon={Plus} size={ButtonSize.COMPACT} onclick={() => edits.openForm()} />{/if}
    </div>
    {#if edits.groups.length === 0}
      <p class="muted">{ClassNarrativeText.EDITS_NONE}</p>
    {:else}
      {#each edits.groups as group (group.student.id)}
        <div class="student">
          <div class="who">
            <h3>{group.student.full_name}</h3>
            <span class="muted">{partCountLabel(group.parts.length)}</span>
            {#if resets}<span class="reset"><IconButton label="{ClassNarrativeText.EDIT_RESET}: {group.student.full_name}" icon={Undo2} variant={ButtonVariant.GHOST} onclick={() => void edits.resetStudent(group)} /></span>{/if}
          </div>
          {#each group.parts as part (part.id)}
            <div class="part">
            <dl class="rows">
              <div>
                <dt>{ClassNarrativeText.EDIT_PART}</dt>
                <dd>{[part.subject_name, NARRATIVE_PART_LABEL[part.field as NarrativePart] ?? part.field].filter(Boolean).join(": ")}</dd>
              </div>
              <div>
                <dt>{ClassNarrativeText.EDIT_TEXT_LABEL}</dt>
                <dd class="words">{part.text}</dd>
              </div>
              <div>
                <dt>{ClassNarrativeText.EDIT_REASON}</dt>
                <dd>{part.reason}</dd>
              </div>
              <div>
                <dt>{ClassNarrativeText.EDIT_WRITER}</dt>
                <dd>{part.edited_by_name}</dd>
              </div>
            </dl>
            {#if writes}<IconButton label="{ClassNarrativeText.EDIT_PART_EDIT}: {group.student.full_name}, {[part.subject_name, NARRATIVE_PART_LABEL[part.field as NarrativePart] ?? part.field].filter(Boolean).join(': ')}" icon={Pencil} variant={ButtonVariant.GHOST} onclick={() => edits.editPart(part)} />{/if}
            </div>
          {/each}
        </div>
      {/each}
    {/if}
  </section>
</Card>

<Dialog id="narrative-edit-form" title={edits.editing ? ClassNarrativeText.EDIT_DIALOG_EDIT_TITLE : ClassNarrativeText.EDIT_DIALOG_TITLE} open={edits.open} onclose={() => edits.closeForm()}>
  <div class="form">
    <p class="muted">{ClassNarrativeText.EDIT_DIALOG_NOTE}</p>
    <Select id="edit-student" label={ClassNarrativeText.EDIT_STUDENT} required options={students} value={edits.studentId} disabled={edits.editing !== null} onchange={(value) => edits.chooseStudent(value)} />
    {#if edits.kind !== NarrativeKind.MONTHLY}<Select id="edit-subject" label={ClassNarrativeText.EDIT_SUBJECT} required options={subjects} value={edits.subjectId} disabled={edits.editing !== null} onchange={(value) => edits.pick(value)} />{/if}
    <Select id="edit-part" label={ClassNarrativeText.EDIT_PART} required options={parts} value={edits.field} disabled={edits.editing !== null} onchange={(value) => edits.choosePart(value as NarrativePart | "")} />
    {#if !edits.editing && edits.existing}<p class="muted" role="status">{ClassNarrativeText.EDIT_EXISTS_NOTE}</p>{/if}
    {#if !withSubject}<p class="muted">{ClassNarrativeText.EDIT_PART_HOMEROOM}</p>{/if}
    <Textarea id="edit-text" label={ClassNarrativeText.EDIT_TEXT} required rows={5} maxlength={max} bind:value={edits.text} />
    <TextInput id="edit-reason" label={ClassNarrativeText.EDIT_REASON} required maxlength={edits.maxReason} bind:value={edits.reason} />
  </div>
  {#snippet footer()}
    <Button label={ClassNarrativeText.EDIT_CANCEL} variant={ButtonVariant.GHOST} onclick={() => edits.closeForm()} />
    <Button label={ClassNarrativeText.EDIT_SAVE} disabled={!edits.canSave} loading={edits.working} onclick={() => void edits.save()} />
  {/snippet}
</Dialog>

<style lang="scss">
  .edits,
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .student {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding-top: var(--space-3);
    border-top: 1px solid var(--color-border);
  }

  .who {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  h3 {
    margin: 0;
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .reset {
    margin-left: auto;
  }

  .part {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .words {
    white-space: pre-line;
  }

  .rows {
    flex: 1;
    @include iep-detail-list(9rem);
  }
</style>
