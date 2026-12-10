<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import NarrativeObjectiveGrid from "./NarrativeObjectiveGrid.svelte";
  import NarrativeObjectiveReader from "./NarrativeObjectiveReader.svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, NarrativeReaderText } from "#lib/constants/class-narrative.ts";
  import { SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { readsOnly } from "#lib/utils/class-narrative-sections.ts";
  import { cellLegend, markedStudents } from "#lib/utils/class-narrative-grid.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // A monthly subject in the workspace: its name and month with Save and Done, the objectives, then the level of each student. Who only reads it sees
  // each objective with how the class stands at it, as on the reader of the tracker.
  let { state, subject, nav }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet } = $props();

  // The page keys the sheet by subject, so the selection lives as long as the subject is open.
  const grid = untrack(() => new ObjectiveGridState(state, subject.subject_id));
  const disabled = $derived(!subject.can_write || subject.done);
  const reader = $derived(readsOnly(subject));
  const marked = $derived(markedStudents(state.draft(subject.subject_id), state.students));
  const missing = $derived(subject.can_write && !subject.done && subject.version > 0 ? state.doneProblems(subject.subject_id) : []);
  const writers = $derived(subject.writers.map((writer) => writer.name).join(", "));
  const kicker = $derived([ClassNarrativeText.OBJECTIVES, subject.scale ? SCALE_LABEL[subject.scale] : "", writers ? `${ClassNarrativeText.WRITTEN_BY} ${writers}` : ""].filter(Boolean).join(" · "));
</script>

<NarrativeSheetFrame id="narrative-{subject.subject_id}" {kicker} title={subject.subject_name} month={monthLabel(state.month)}>
  {#snippet actions()}
    {@render nav?.()}
    <NarrativeUnitActions {state} unitKey={subject.subject_id} unit={subject} doneLabel={ClassNarrativeText.MARK_DONE} />
  {/snippet}
  {#snippet main()}
    <div class="content">
      {#if reader}
        <NarrativeObjectiveReader {subject} students={state.students} bare />
      {:else}
        <NarrativeObjectiveGrid {grid} scale={subject.scale} {disabled}>
          {#snippet legend()}
            <div class="legend">
              <span>{cellLegend(subject.scale, ClassNarrativeText.NOT_ASSESSED)}</span>
              <span class="count">{marked.marked} {NarrativeReaderText.OF} {marked.total} {ClassNarrativeText.STUDENTS_MARKED}</span>
            </div>
          {/snippet}
        </NarrativeObjectiveGrid>
        {#if missing.length > 0}
          <div class="before" role="status">
            <p>{ClassNarrativeText.BEFORE_DONE}</p>
            <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
          </div>
        {/if}
      {/if}
    </div>
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .content {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }

  .count {
    font-variant-numeric: tabular-nums;
  }

  .before {
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-warning-soft);
    font-size: var(--text-sm);

    p {
      margin: 0 0 var(--space-1);
      font-weight: 600;
    }

    ul {
      margin: 0;
      padding-left: var(--space-5);
    }
  }
</style>
