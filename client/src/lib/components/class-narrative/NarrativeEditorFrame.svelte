<script lang="ts">
  import type { Snippet } from "svelte";
  import { Avatar, Badge, Button, ListPopover } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT } from "#lib/constants/class-narrative.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { visibleWriters, writerInitials } from "#lib/utils/class-report.ts";

  type Unit = { writers: { person_id: string; name: string }[]; done: boolean; can_write: boolean; can_reopen: boolean; version: number };

  // What the card of a subject and the card of the homeroom summary share: the title with who writes it, the body, and the bar at the foot with what the
  // writer may do. `unitKey` is the subject, or SUMMARY_KEY. `nav` is the way to the next section, `aside` a small control beside the title.
  let { id, title, state, unitKey, unit, nav, aside, children }: { id: string; title: string; state: ClassNarrativeState; unitKey: string; unit: Unit; nav?: Snippet; aside?: Snippet; children: Snippet } = $props();

  const names = $derived(visibleWriters(unit.writers));
  const missing = $derived(unit.can_write && !unit.done && unit.version > 0 ? state.doneProblems(unitKey) : []);
</script>

<section class="frame" aria-labelledby={id}>
    <div class="head">
      <h2 {id}>{title}</h2>
      {#if unit.writers.length > 0}
        <ul class="writers" aria-label={ClassNarrativeText.WRITTEN_BY}>
          {#each names.shown as writer (writer.person_id)}
            <li class="chip"><Avatar text={writerInitials(writer.name)} />{writer.name}</li>
          {/each}
          {#if names.rest.length > 0}
            <li><ListPopover id="{id}-writers" label="+{names.rest.length}" dialogLabel="{ClassNarrativeText.WRITTEN_BY}: {title}" groups={[{ items: unit.writers.map((writer) => ({ label: writer.name })) }]} /></li>
          {/if}
        </ul>
      {/if}
      {@render aside?.()}
    </div>
    <div class="body">{@render children()}</div>
    {#if missing.length > 0}
      <div class="before" role="status">
        <p>{ClassNarrativeText.BEFORE_DONE}</p>
        <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
      </div>
    {/if}
    <div class="foot">
      <div class="nav">{@render nav?.()}</div>
      <div class="state">{#if unit.done}<Badge label={ClassNarrativeText.DONE} />{/if}</div>
      {#if unit.can_write || unit.can_reopen}
        <div class="buttons">
          {#if unit.done}
            <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={!state.canReopen(unitKey)} onclick={() => void state.reopen(unitKey)} />
          {:else}
            <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.saving === unitKey} disabled={!state.canSave(unitKey)} onclick={() => void state.save(unitKey)} />
            <Button label={ClassNarrativeText.MARK_DONE} title={state.hasOpenRevision(unitKey) ? "Resolve all requested revisions before marking this section as done." : undefined} disabled={!state.canMarkDone(unitKey)} onclick={() => void state.markDone(unitKey)} />
          {/if}
        </div>
      {/if}
    </div>
  </section>

<style lang="scss">
  .frame {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 600;
  }

  .writers {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-4);
    margin: 0 0 0 auto;
    padding: 0;
    list-style: none;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .chip :global(.avatar) {
    width: 1.5rem;
    height: 1.5rem;
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .before {
    color: var(--color-text-muted);
    font-size: var(--text-sm);

    p {
      margin: 0 0 var(--space-1);
    }

    ul {
      margin: 0;
      padding-left: var(--space-5);
    }
  }

  // Stays at the foot of the screen while the words are long.
  .foot {
    position: sticky;
    bottom: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0 calc(-1 * var(--space-6)) calc(-1 * var(--space-6));
    padding: var(--space-3) var(--space-6);
    border-top: 1px solid var(--color-border-subtle);
    border-radius: 0 0 var(--radius-lg) var(--radius-lg);
    background: var(--color-surface-card);
  }

  .nav {
    display: flex;
    gap: var(--space-2);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-left: auto;
  }
</style>
