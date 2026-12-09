<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import NarrativeObjectiveGrid from "./NarrativeObjectiveGrid.svelte";
  import NarrativeObjectivePanel from "./NarrativeObjectivePanel.svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { readsOnly } from "#lib/utils/class-narrative-sections.ts";
  import { CELL_LEVELS, cellLabel, placedCount } from "#lib/utils/class-narrative-grid.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // A monthly subject as one sheet: its name and month, the keys of the levels with Save and Mark as Done, then the grid and the panel beside it.
  let { state, subject, nav, review }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet; review?: Snippet } = $props();

  // The page keys the sheet by subject, so the selection lives as long as the subject is open.
  const grid = untrack(() => new ObjectiveGridState(state, subject.subject_id));
  const disabled = $derived(!subject.can_write || subject.done);
  const placed = $derived(placedCount(state.draft(subject.subject_id), state.students));
  const missing = $derived(subject.can_write && !subject.done && subject.version > 0 ? state.doneProblems(subject.subject_id) : []);
  const writers = $derived(subject.writers.map((writer) => writer.name).join(", "));
  const kicker = $derived([ClassNarrativeText.OBJECTIVES, subject.scale ? SCALE_LABEL[subject.scale] : "", writers ? `${ClassNarrativeText.WRITTEN_BY} ${writers}` : ""].filter(Boolean).join(" · "));
</script>

<NarrativeSheetFrame id="narrative-{subject.subject_id}" {kicker} title={subject.subject_name} month={monthLabel(state.month)}>
  {#snippet tools()}
    {#if !disabled}
      {#each CELL_LEVELS as level (level)}
        <span class="key-line"><kbd>{level}</kbd>{cellLabel(level, subject.scale, ClassNarrativeText.NOT_ASSESSED, "")}</span>
      {/each}
      <span class="hint">{ClassNarrativeText.GRID_HINT}</span>
    {/if}
  {/snippet}
  {#snippet actions()}
    {@render nav?.()}
    {#if placed.total > 0}<span class="meta">{placed.placed}/{placed.total} {ClassNarrativeText.PLACED}</span>{/if}
    <NarrativeUnitActions {state} unitKey={subject.subject_id} unit={subject} doneLabel={ClassNarrativeText.MARK_DONE} />
  {/snippet}
  {#snippet main()}
    <div class="grid-wrap"><NarrativeObjectiveGrid {grid} scale={subject.scale} {disabled} /></div>
  {/snippet}
  {#snippet panel()}
    <!-- Who only reads the subject sees where the narrative stands beside it, the writer the tools of the cell. -->
    {#if readsOnly(subject) && review}{@render review()}{:else}<NarrativeObjectivePanel {grid} scale={subject.scale} {disabled} {missing} />{/if}
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .key-line {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.25rem;
    height: 1.25rem;
    padding: 0 var(--space-1);
    border: 1px solid var(--color-border);
    border-bottom-width: 2px;
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-text-muted);
    font: inherit;
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .hint {
    color: var(--color-text-placeholder);
    font-size: var(--text-sm);
  }

  .meta {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .grid-wrap {
    padding-top: var(--space-4);

    :global(.list) {
      padding: 0 var(--space-4);
    }
  }
</style>
