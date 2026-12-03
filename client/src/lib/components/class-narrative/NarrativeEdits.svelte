<script lang="ts">
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { Button, Card, Select, Textarea, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeKind, NARRATIVE_PART_LABEL, NarrativePart, NarrativeStatus } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { needsSubject } from "#lib/utils/class-narrative-edits.ts";

  // From the start, with the narrative of the class, and after it is approved: a part changed for one student only, with a reason, and what the editor has not yet looked at.
  let { state, edits }: { state: ClassNarrativeState; edits: ClassNarrativeEditsState } = $props();

  const permissions = $derived(session.user?.permissions ?? []);
  // The editor holds the narrative: nothing is written for a student until it is decided.
  const writes = $derived(permissions.includes(Permission.REPORT_WRITE) && state.narrative?.status !== NarrativeStatus.EDITOR_REVIEW);
  const manages = $derived(permissions.includes(Permission.REPORT_MANAGE));
  const students = $derived([{ value: "", label: "" }, ...state.students.map((row) => ({ value: row.id, label: row.full_name }))]);
  const subjects = $derived([{ value: "", label: "" }, ...edits.subjects.filter((row) => row.can_write).map((row) => ({ value: row.subject_id, label: row.subject_name }))]);
  const parts = $derived([{ value: "", label: "" }, ...edits.partOptions]);
  const withSubject = $derived(edits.field === "" || needsSubject(edits.kind, edits.field));
  const max = $derived(edits.field === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);
</script>

<Card>
  <section class="edits" aria-labelledby="narrative-edits">
    <h2 id="narrative-edits">{ClassNarrativeText.EDITS_TITLE}</h2>
    {#if writes}
      <p class="muted">{ClassNarrativeText.EDITS_NOTE}</p>
      <Select id="edit-student" label={ClassNarrativeText.EDIT_STUDENT} options={students} value={edits.studentId} onchange={(value) => (edits.studentId = value)} />
      {#if edits.kind !== NarrativeKind.MONTHLY}<Select id="edit-subject" label={ClassNarrativeText.EDIT_SUBJECT} options={subjects} value={edits.subjectId} onchange={(value) => edits.pick(value)} />{/if}
      <Select id="edit-part" label={ClassNarrativeText.EDIT_PART} options={parts} value={edits.field} onchange={(value) => (edits.field = value as NarrativePart | "")} />
      {#if !withSubject}<p class="muted">{ClassNarrativeText.EDIT_PART_HOMEROOM}</p>{/if}
      <Textarea id="edit-text" label={ClassNarrativeText.EDIT_TEXT} rows={5} maxlength={max} bind:value={edits.text} />
      <TextInput id="edit-reason" label={ClassNarrativeText.EDIT_REASON} maxlength={edits.maxReason} bind:value={edits.reason} />
      <div class="row"><Button label={ClassNarrativeText.EDIT_SAVE} disabled={edits.problem !== null || edits.working} loading={edits.working} onclick={() => void edits.save()} /></div>
    {/if}
    <h3>{ClassNarrativeText.EDITS_WAITING}</h3>
    {#if edits.pending.length === 0}
      <p class="muted">{ClassNarrativeText.EDITS_NONE}</p>
    {:else}
      <ul>
        {#each edits.pending as edit (edit.id)}
          <li>
            <strong>{edit.student.full_name}</strong>
            <span class="muted">{edit.subject_name ?? ""} {NARRATIVE_PART_LABEL[edit.field as NarrativePart] ?? edit.field}</span>
            <span>{edit.reason}</span>
            <span class="muted">{edit.edited_by_name}</span>
            {#if writes || manages}<Button label={ClassNarrativeText.EDIT_RESET} variant={ButtonVariant.OUTLINE} onclick={() => void edits.reset(edit)} />{/if}
            {#if manages}<Button label={ClassNarrativeText.EDIT_REVISE} variant={ButtonVariant.OUTLINE} onclick={() => edits.openRevise(edit)} />{/if}
          </li>
        {/each}
      </ul>
      {#if manages}<div class="row"><Button label={ClassNarrativeText.EDIT_REVIEWED} disabled={edits.working} loading={edits.working} onclick={() => void edits.reviewAll()} /></div>{/if}
    {/if}
  </section>
</Card>

<RevisionDialog
  id="narrative-edit-revision"
  title={ClassNarrativeText.EDIT_REVISE_TITLE}
  commentLabel={ClassNarrativeText.EDIT_REVISE_COMMENT}
  closeLabel={ClassNarrativeText.CLOSE}
  confirmLabel={ClassNarrativeText.EDIT_REVISE_CONFIRM}
  open={edits.revising !== null}
  comment={edits.comment}
  maxLength={edits.maxComment}
  refusal={edits.refusal}
  saving={edits.working}
  canSubmit={edits.canRevise}
  oncomment={(value) => (edits.comment = value)}
  onsubmit={() => void edits.submitRevise()}
  onclose={() => edits.closeRevise()}
/>

<style lang="scss">
  .edits {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2,
  h3 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .row {
    display: flex;
    justify-content: flex-end;
  }
</style>
