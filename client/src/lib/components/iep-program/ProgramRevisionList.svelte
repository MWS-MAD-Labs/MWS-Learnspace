<script lang="ts">
  import { Badge, Button } from "#lib/components/ui/index.ts";
  import { IepPointText } from "#lib/constants/copy.ts";
  import { IepPointStep, type IepProgramSection } from "#lib/constants/iep-program.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { IepProgramState } from "#lib/stores/iep-program.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { pointActions, pointBadge, pointMeta, sectionNotes } from "#lib/utils/iep-program.ts";

  // The points to revise in a section, oldest first, each with where it stands and the answers the person may give.
  let { state: program, section }: { state: IepProgramState; section: IepProgramSection } = $props();

  const doc = $derived(program.program!);
  const email = $derived(session.user?.email);
  const points = $derived(sectionNotes(doc, section).map((note) => ({ note, badge: pointBadge(note), can: pointActions(doc, note, email) })));
  const off = $derived(program.editing !== null || program.saving);
</script>

{#if points.length > 0}
  <section class="points" aria-labelledby="program-points-{section}">
    <h3 id="program-points-{section}">{IepPointText.TITLE}</h3>
    <ul>
      {#each points as { note, badge, can } (note.id)}
        <li>
          <div class="head">
            <span class="meta">{pointMeta(note, email)}</span>
            <Badge label={badge.label} tone={badge.tone} />
          </div>
          <p class="text">{note.text}</p>
          {#if note.question}<p class="text asked"><span class="meta">{IepPointText.ASKED}</span> {note.question}</p>{/if}
          {#if Object.values(can).some(Boolean)}
            <div class="answers">
              {#if can.address}<Button label={IepPointText.ADDRESS} size={ButtonSize.COMPACT} disabled={off} onclick={() => void program.addressPoint(note)} />{/if}
              {#if can.ask}<Button label={IepPointText.ASK} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} disabled={off} onclick={() => program.openPoint(IepPointStep.ASK, section, note)} />{/if}
              {#if can.reply}
                <Button label={IepPointText.REPLY} size={ButtonSize.COMPACT} disabled={off} onclick={() => program.openPoint(IepPointStep.REPLY, section, note)} />
                <Button label={IepPointText.CLOSE} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} disabled={off} onclick={() => void program.closeUnclear(note)} />
              {/if}
              {#if can.edit}<Button label={IepPointText.EDIT} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} disabled={off} onclick={() => program.openPoint(IepPointStep.EDIT, section, note)} />{/if}
              {#if can.remove}<Button label={IepPointText.REMOVE} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} disabled={off} onclick={() => void program.removePoint(note)} />{/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style lang="scss">
  .points,
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    overflow-wrap: anywhere;
  }

  .text {
    margin: 0;
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .asked {
    padding-inline-start: var(--space-3);
    border-inline-start: 2px solid var(--color-warning);
  }

  .answers {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
