<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import NarrativeGroupEditor from "./NarrativeGroupEditor.svelte";
  import { Avatar, Badge, Button, Card, ListPopover } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NARRATIVE_LEVEL_NAME, NARRATIVE_PROBLEM_TEXT, NarrativeProblem, SUMMARY_KEY, SUMMARY_PARTS } from "#lib/constants/class-narrative.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { freeLevels } from "#lib/utils/class-narrative.ts";
  import { visibleWriters, writerInitials } from "#lib/utils/class-report.ts";
  import type { NarrativeSummary } from "#lib/validation/class-narrative.ts";

  // The homeroom summary of a monthly narrative: the highlights across the subjects and the parts about the whole student, written by the homeroom teacher
  // for each group of students.
  let { state, summary }: { state: ClassNarrativeState; summary: NarrativeSummary } = $props();

  const draft = $derived(state.draft(SUMMARY_KEY));
  const disabled = $derived(!summary.can_write || summary.done);
  const problems = $derived(state.problems(SUMMARY_KEY).filter((problem) => problem !== NarrativeProblem.GROUP_WITHOUT_STUDENTS));
  const free = $derived(freeLevels(draft));
  const left = $derived(state.leftOut(SUMMARY_KEY));
  const names = $derived(visibleWriters(summary.writers));
  const missing = $derived(state.doneProblems(SUMMARY_KEY));
</script>

<Card>
  <section class="summary" aria-labelledby="narrative-summary">
    <div class="head">
      <h2 id="narrative-summary">{ClassNarrativeText.SUMMARY_TITLE}</h2>
      {#if summary.writers.length > 0}
        <ul class="writers" aria-label={ClassNarrativeText.WRITTEN_BY}>
          {#each names.shown as writer (writer.person_id)}
            <li class="chip"><Avatar text={writerInitials(writer.name)} />{writer.name}</li>
          {/each}
          {#if names.rest.length > 0}
            <li><ListPopover id="narrative-summary-writers" label="+{names.rest.length}" dialogLabel="{ClassNarrativeText.WRITTEN_BY}: {ClassNarrativeText.SUMMARY_TITLE}" groups={[{ items: summary.writers.map((writer) => ({ label: writer.name })) }]} /></li>
          {/if}
        </ul>
      {/if}
    </div>
    <p class="note">{ClassNarrativeText.SUMMARY_NOTE}</p>
    {#each draft.groups as group (group.level)}
      <NarrativeGroupEditor {state} subjectId={SUMMARY_KEY} {group} parts={SUMMARY_PARTS} {disabled} />
    {/each}
    {#if draft.groups.length === 0 && !disabled}<p class="note">{ClassNarrativeText.SUMMARY_NO_GROUPS}</p>{/if}
    {#if left.length > 0 && draft.groups.length > 0 && !disabled}
      <p class="note">
        {ClassNarrativeText.LEFT_OUT}
        <ListPopover id="narrative-summary-left" label={String(left.length)} dialogLabel={ClassNarrativeText.LEFT_OUT} groups={[{ items: left.map((student) => ({ label: student.full_name })) }]} />
      </p>
    {/if}
    {#each problems as problem (problem)}<p class="note" role="alert">{NARRATIVE_PROBLEM_TEXT[problem]}</p>{/each}
    {#if !disabled && free.length > 0}
      <div class="levels" role="group" aria-label={ClassNarrativeText.ADD_LEVEL}>
        {#each free as level (level)}
          <Button label="{ClassNarrativeText.ADD_LEVEL} Level {level}" title={NARRATIVE_LEVEL_NAME[level]} icon={Plus} variant={ButtonVariant.GHOST} size={ButtonSize.COMPACT} onclick={() => state.addGroup(SUMMARY_KEY, level)} />
        {/each}
      </div>
    {/if}
    {#if summary.can_write && !summary.done && summary.version > 0 && missing.length > 0}
      <div class="before" role="status">
        <p class="note">{ClassNarrativeText.BEFORE_DONE}</p>
        <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
      </div>
    {/if}
    {#if summary.can_write || summary.can_reopen}
      <div class="footer">
        <div class="state">{#if summary.done}<Badge label={ClassNarrativeText.DONE} />{/if}</div>
        <div class="buttons">
          {#if summary.done}
            <Button label={ClassNarrativeText.REOPEN} variant={ButtonVariant.OUTLINE} disabled={!state.canReopen(SUMMARY_KEY)} onclick={() => void state.reopen(SUMMARY_KEY)} />
          {:else}
            <Button label={ClassNarrativeText.SAVE} variant={ButtonVariant.OUTLINE} loading={state.saving === SUMMARY_KEY} disabled={!state.canSave(SUMMARY_KEY)} onclick={() => void state.save(SUMMARY_KEY)} />
            <Button label={ClassNarrativeText.MARK_DONE} disabled={!state.canMarkDone(SUMMARY_KEY)} onclick={() => void state.markDone(SUMMARY_KEY)} />
          {/if}
        </div>
      </div>
    {/if}
  </section>
</Card>

<style lang="scss">
  .summary {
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

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .writers {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--space-2);
    margin: 0 0 0 auto;
    padding: 0;
    list-style: none;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-3) var(--space-1) var(--space-1);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);
  }

  .chip :global(.avatar) {
    width: 1.5rem;
    height: 1.5rem;
  }

  .before {
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-accent);
    font-size: var(--text-sm);

    p {
      margin: 0 0 var(--space-1);
    }

    ul {
      margin: 0;
      padding-left: var(--space-5);
    }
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
