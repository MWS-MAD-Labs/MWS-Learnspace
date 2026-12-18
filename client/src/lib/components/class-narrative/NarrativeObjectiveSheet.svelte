<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import NarrativeObjectiveLevels from "./NarrativeObjectiveLevels.svelte";
  import NarrativeObjectiveList from "./NarrativeObjectiveList.svelte";
  import NarrativeObjectiveReader from "./NarrativeObjectiveReader.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import { ListPopover, TabList } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, NARRATIVE_DONE_TEXT, ObjectiveReligionTab, ObjectiveView } from "#lib/constants/class-narrative.ts";
  import { SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { readsOnly, unitStatus } from "#lib/utils/class-narrative-sections.ts";
  import { completeObjectives } from "#lib/utils/class-narrative-grid.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // A monthly subject in the workspace: its name and month with Save and Done, the objectives, then the level of each student. Who only reads it sees
  // each objective with how the class stands at it, as on the reader of the tracker.
  let { state, subject, nav }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet } = $props();

  // The page keys the sheet by subject, so the selection lives as long as the subject is open.
  const grid = untrack(() => new ObjectiveGridState(state, subject.subject_id));
  const disabled = $derived(!subject.can_write || subject.done);
  const reader = $derived(readsOnly(subject));
  const complete = $derived(completeObjectives(state.draft(subject.subject_id), state.students));
  const tabs = $derived([
    { value: ObjectiveView.OBJECTIVES, label: ClassNarrativeText.TAB_OBJECTIVES, count: grid.objectives.length },
    { value: ObjectiveView.LEVELS, label: ClassNarrativeText.TAB_LEVELS, dot: !disabled && complete.complete < complete.total },
  ]);
  const religionTabs = $derived([
    ...grid.religionTabs.map((tab): { value: string; label: string; count: number; dot?: boolean } => ({ value: tab.religion, label: tab.label, count: tab.objectives })),
    ...(grid.unset.length > 0 ? [{ value: ObjectiveReligionTab.NOT_SET, label: ClassNarrativeText.RELIGION_TAB_NOT_SET, count: grid.unset.length, dot: true }] : []),
  ]);
  const missing = $derived(subject.can_write && !subject.done && subject.version > 0 ? state.doneProblems(subject.subject_id) : []);
  const writers = $derived(subject.writers.map((writer) => writer.name).join(", "));
  const kicker = $derived([ClassNarrativeText.OBJECTIVES, subject.scale ? SCALE_LABEL[subject.scale] : "", writers ? `${ClassNarrativeText.WRITTEN_BY} ${writers}` : ""].filter(Boolean).join(" · "));
</script>

{#snippet objectiveTabs()}
  <TabList id="objective-view-{subject.subject_id}" label={ClassNarrativeText.SUBJECT_PARTS} {tabs} value={grid.view} onchange={(value) => grid.setView(value)} />
{/snippet}

<NarrativeSheetFrame id="narrative-{subject.subject_id}" {kicker} title={subject.subject_name} month={monthLabel(state.month)} status={unitStatus(subject)} tabRow={reader ? undefined : objectiveTabs}>
  {#snippet actions()}
    {@render nav?.()}
    <NarrativeUnitActions {state} unitKey={subject.subject_id} unit={subject} doneLabel={ClassNarrativeText.MARK_DONE} />
  {/snippet}
  {#snippet main()}
    <NarrativeRevisionNotice narrativeState={state} subjectId={subject.subject_id} canResolve={subject.can_write} />
    {#if reader}
      <div class="content"><NarrativeObjectiveReader {subject} students={state.students} bare /></div>
    {:else}
      {#if grid.withoutReligion.length > 0}
        <div class="faith" role="status">
          <ListPopover id="no-religion-{subject.subject_id}" label="{grid.withoutReligion.length} {ClassNarrativeText.RELIGION_NOT_SET}" dialogLabel={ClassNarrativeText.RELIGION_NOT_SET} groups={[{ items: grid.withoutReligion.map((student) => ({ label: student.full_name })) }]} />
          <span>{ClassNarrativeText.RELIGION_NOT_SET_HINT}</span>
        </div>
      {/if}
      {#if religionTabs.length > 1 && grid.tab}
        <div class="religions"><TabList id="objective-religion-{subject.subject_id}" label={ClassNarrativeText.RELIGIONS} tabs={religionTabs} value={grid.tab} onchange={(value) => grid.setTab(value)} /></div>
      {/if}
      {#if grid.notSet}<p class="not-set" role="status">{ClassNarrativeText.NOT_SET_HINT}</p>{/if}
      {#if grid.view === ObjectiveView.OBJECTIVES}
        <NarrativeObjectiveList {grid} {disabled} />
      {:else}
        <NarrativeObjectiveLevels {grid} {disabled} />
      {/if}
      {#if missing.length > 0}
        <div class="before" role="status">
          <p>{ClassNarrativeText.BEFORE_DONE}</p>
          <ul>{#each missing as problem (problem)}<li>{NARRATIVE_DONE_TEXT[problem]}</li>{/each}</ul>
        </div>
      {/if}
    {/if}
  {/snippet}
</NarrativeSheetFrame>

<style lang="scss">
  .content {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5) var(--space-6) var(--space-6);
  }

  .faith {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin: var(--space-4) var(--space-6) 0;
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-warning-soft);
    font-size: var(--text-sm);
  }

  .not-set {
    margin: var(--space-4) var(--space-6) 0;
    font-size: var(--text-sm);
    color: var(--color-text-muted);
  }

  .religions {
    padding: var(--space-4) var(--space-6) 0;
  }

  .before {
    margin: 0 var(--space-6) var(--space-6);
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
