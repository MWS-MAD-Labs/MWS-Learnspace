<script lang="ts">
  import { Plus } from "@lucide/svelte";
  import NarrativeGroupEditor from "./NarrativeGroupEditor.svelte";
  import { ActionsMenu, ListPopover, SegmentedControl } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_PROBLEM_TEXT, NarrativeProblem, type NarrativePart } from "#lib/constants/class-narrative.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { freeLevels } from "#lib/utils/class-narrative.ts";
  import { pickLevel } from "#lib/utils/class-narrative-sections.ts";

  // The groups of a subject or of the homeroom summary, one level at a time.
  let { state: store, subjectId, parts, disabled }: { state: ClassNarrativeState; subjectId: string; parts: readonly NarrativePart[]; disabled: boolean } = $props();

  const draft = $derived(store.draft(subjectId));
  const ordered = $derived([...draft.groups].sort((a, b) => a.level - b.level));
  let chosen = $state<number | null>(null);
  const active = $derived(pickLevel(ordered.map((group) => group.level), chosen));
  const group = $derived(ordered.find((row) => row.level === active));
  const free = $derived(freeLevels(draft, store.levels));
  const left = $derived(store.leftOut(subjectId));
  // A group with no student yet says what to do inside the group, not as a warning.
  const problems = $derived(store.problems(subjectId).filter((problem) => problem !== NarrativeProblem.GROUP_WITHOUT_STUDENTS));
  const add = (level: number) => {
    store.addGroup(subjectId, level);
    chosen = level;
  };
</script>

<section class="levels" aria-labelledby="levels-{subjectId}">
  <div class="head">
    <h3 id="levels-{subjectId}">{ClassNarrativeText.LEVELS}</h3>
    {#if ordered.length > 0}
      <SegmentedControl id="levels-pick-{subjectId}" legend={ClassNarrativeText.LEVELS} options={ordered.map((row) => ({ value: String(row.level), label: `${ClassNarrativeText.LEVEL} ${row.level}` }))} value={String(active)} onchange={(value) => (chosen = Number(value))} />
    {/if}
    {#if !disabled && free.length > 0}
      <div class="add"><ActionsMenu id="levels-add-{subjectId}" label="{ClassNarrativeText.ADD_LEVEL} {ClassNarrativeText.LEVEL}" icon={Plus} items={free.map((level) => ({ label: `${ClassNarrativeText.ADD_LEVEL} ${ClassNarrativeText.LEVEL} ${level}`, action: () => add(level) }))} /></div>
    {/if}
  </div>
  {#if group}
    {#key group.level}<NarrativeGroupEditor state={store} {subjectId} {group} {parts} {disabled} />{/key}
  {:else if !disabled}
    <p class="note">{ClassNarrativeText.NO_GROUPS}</p>
  {/if}
  {#if left.length > 0 && ordered.length > 0 && !disabled}
    <p class="note">
      {ClassNarrativeText.LEFT_OUT}
      <ListPopover id="levels-left-{subjectId}" label={String(left.length)} dialogLabel={ClassNarrativeText.LEFT_OUT} groups={[{ items: left.map((student) => ({ label: student.full_name })) }]} />
    </p>
  {/if}
  {#each problems as problem (problem)}<p class="note" role="alert">{NARRATIVE_PROBLEM_TEXT[problem]}</p>{/each}
</section>

<style lang="scss">
  .levels {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  h3 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: 600;
  }

  .add {
    margin-left: auto;
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
