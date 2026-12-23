<script lang="ts" generics="N extends Pick<IepNote, 'id' | 'text' | 'author' | 'created_at' | 'resolved_at' | 'field'>">
  import { Check, X } from "@lucide/svelte";
  import { Badge, IconButton } from "#lib/components/ui/index.ts";
  import { IepNoteText } from "#lib/constants/copy.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { NOTE_FIELD_LABEL } from "#lib/utils/iep-goal-table.ts";
  import { canResolveNote, canWithdrawNote } from "#lib/utils/iep.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { IepNote } from "#lib/validation/iep.ts";

  // `canWrite` may resolve a note, `canManage` may take back their own.
  type Keeper = { saving: boolean; resolveNote: (note: N) => unknown; withdrawNote: (note: N) => unknown };
  type Props = { notes: readonly N[]; state: Keeper; canWrite: boolean; canManage: boolean; disabled?: boolean };
  let { notes, state, canWrite, canManage, disabled = false }: Props = $props();
</script>

{#if notes.length > 0}
  <ul class="notes" aria-label={IepNoteText.CAPTION}>
    {#each notes as note (note.id)}
      <li class="note" class:resolved={note.resolved_at !== null}>
        <div class="body">
          {#if note.field}<p class="meta">{IepNoteText.TO_REVISE} {NOTE_FIELD_LABEL[note.field]}</p>{/if}
          <p class="text">{note.text}</p>
          <p class="meta">{IepNoteText.BY} {note.author}, {shortDateLabel(note.created_at.slice(0, 10))}</p>
        </div>
        <div class="aside">
          <Badge label={note.resolved_at === null ? IepNoteText.OPEN : IepNoteText.RESOLVED} tone={note.resolved_at === null ? BadgeTone.WARNING : BadgeTone.NEUTRAL} />
          {#if canResolveNote(note, canWrite)}
            <IconButton label={IepNoteText.RESOLVE} icon={Check} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={disabled || state.saving} onclick={() => state.resolveNote(note)} />
          {/if}
          {#if canWithdrawNote(note, canManage, session.user?.email)}
            <IconButton label={IepNoteText.WITHDRAW} icon={X} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={disabled || state.saving} onclick={() => state.withdrawNote(note)} />
          {/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style lang="scss">
  .notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .note {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-primary-soft);
  }

  .resolved {
    background: var(--color-surface-sunken);
    color: var(--color-text-muted);
  }

  .body {
    min-width: 0;
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
    white-space: pre-line;
  }

  .meta {
    margin: var(--space-1) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .aside {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--space-1);
  }
</style>
