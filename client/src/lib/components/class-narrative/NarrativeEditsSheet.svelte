<script lang="ts">
  import type { Snippet } from "svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeTokenText from "./NarrativeTokenText.svelte";
  import { AddButton, Button, Select, Textarea } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NarrativeKind, NarrativePart } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { isEditableNarrative } from "#lib/utils/class-narrative-edits.ts";

  // The page of the parts written for one student: one part at a time, picked by student and part, with the text the class gets for it to compare.
  // Written while the narrative is a draft or sent back; after that it is read as it stands.
  let { state, edits, nav }: { state: ClassNarrativeState; edits: ClassNarrativeEditsState; nav?: Snippet } = $props();

  const permissions = $derived(session.user?.permissions ?? []);
  const open = $derived(isEditableNarrative(state.narrative?.status));
  const isWriter = $derived(state.kind === NarrativeKind.MONTHLY
    ? state.narrative?.summary?.can_write === true
    : edits.subjects.some((row) => row.can_write));
  const writes = $derived(permissions.includes(Permission.REPORT_WRITE) && open && isWriter);
  const resets = $derived(open && (writes || permissions.includes(Permission.REPORT_MANAGE)));
  const subjects = $derived.by(() => {
    const options = edits.subjects.filter((row) => row.can_write || !writes).map((row) => ({ value: row.subject_id, label: row.subject_name }));
    return options.length > 0 ? options : [{ value: "", label: ClassNarrativeText.EDIT_NONE }];
  });
  const max = $derived(edits.field === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);
  const chosen = $derived(edits.studentId !== "" && edits.field !== "");
  const first = $derived(edits.studentName.split(" ")[0] ?? "");
</script>

<NarrativeSheetFrame id="narrative-edits" kicker={ClassNarrativeText.EDITS_KICKER} title={ClassNarrativeText.EDITS_TITLE} month={state.kind === NarrativeKind.MONTHLY ? monthLabel(state.month) : ""}>
  {#snippet actions()}
    {@render nav?.()}
    {#if writes}<AddButton label={ClassNarrativeText.EDIT_ADD} onclick={() => edits.openForm()} />{/if}
  {/snippet}
  {#snippet main()}
    {#if !edits.open}
      <p class="empty">{ClassNarrativeText.EDITS_NONE}</p>
    {:else}
      <form class="form" onsubmit={(event) => { event.preventDefault(); void edits.save(); }}>
        <div class="pick">
          <Select id="edit-student" label={ClassNarrativeText.EDIT_STUDENT} required options={edits.studentOptions} value={edits.studentId} onchange={(value) => edits.chooseStudent(value)} />
          {#if edits.kind !== NarrativeKind.MONTHLY}<Select id="edit-subject" label={ClassNarrativeText.EDIT_SUBJECT} required options={subjects} value={edits.subjectId} onchange={(value) => edits.pick(value)} />{/if}
          <Select id="edit-part" label={ClassNarrativeText.EDIT_PART} required options={edits.partChoices} value={edits.field} onchange={(value) => edits.choosePart(value as NarrativePart | "")} />
        </div>
        {#if chosen}
          <details class="class-text">
            <summary>{ClassNarrativeText.EDIT_CLASS_TEXT}</summary>
            <div class="class-body">
              {#if edits.classText.trim() === ""}<p class="note">{ClassNarrativeText.EDIT_CLASS_TEXT_NONE}</p>{:else}<NarrativeTokenText text={edits.classText} />{/if}
            </div>
          </details>
        {/if}
        <Textarea id="edit-text" label={first ? `${ClassNarrativeText.EDIT_NEW_TEXT_FOR} ${first}` : ClassNarrativeText.EDIT_TEXT} required disabled={!writes} rows={12} maxlength={max} bind:value={edits.text} />
        <Textarea id="edit-reason" label={ClassNarrativeText.EDIT_REASON} required disabled={!writes} rows={2} maxlength={edits.maxReason} bind:value={edits.reason} />
        {#if writes || resets}
          <div class="foot">
            {#if resets && edits.existing}<Button label={ClassNarrativeText.EDIT_REMOVE} title={ClassNarrativeText.EDIT_RESET} variant={ButtonVariant.GHOST} onclick={() => void edits.remove()} />{:else}<span></span>{/if}
            {#if writes}
              <div class="buttons">
                <Button label={ClassNarrativeText.EDIT_CANCEL} variant={ButtonVariant.OUTLINE} disabled={!edits.changed || edits.working} onclick={() => edits.revert()} />
                <Button type={ButtonType.SUBMIT} label={ClassNarrativeText.EDIT_SAVE} disabled={!edits.canSave} loading={edits.working} />
              </div>
            {/if}
          </div>
        {/if}
      </form>
    {/if}
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .empty {
    margin: 0;
    padding: var(--space-5) var(--space-6) var(--space-6);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    width: 100%;
    box-sizing: border-box;
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .pick {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13.75rem, 1fr));
    gap: var(--space-4);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .class-text {
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-page);

    summary {
      padding: var(--space-2) var(--space-3);
      color: var(--color-text-muted);
      font-size: var(--text-sm);
      cursor: pointer;
    }
  }

  .class-body {
    padding: 0 var(--space-3) var(--space-3);
    color: var(--color-text-muted);
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding-top: var(--space-4);
    border-top: 1px solid var(--color-border-subtle);
  }

  .buttons {
    display: flex;
    gap: var(--space-2);
  }
</style>
