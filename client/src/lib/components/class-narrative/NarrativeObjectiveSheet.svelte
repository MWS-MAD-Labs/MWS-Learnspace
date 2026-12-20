<script lang="ts">
  import { Trash2 } from "@lucide/svelte";
  import { untrack, type Snippet } from "svelte";
  import NarrativeObjectiveLevels from "./NarrativeObjectiveLevels.svelte";
  import NarrativeObjectiveList from "./NarrativeObjectiveList.svelte";
  import NarrativeObjectiveReader from "./NarrativeObjectiveReader.svelte";
  import NarrativeRevisionNotice from "./NarrativeRevisionNotice.svelte";
  import NarrativeSheetFrame from "./NarrativeSheetFrame.svelte";
  import NarrativeUnitActions from "./NarrativeUnitActions.svelte";
  import { Button, IconButton, Select, TabList, TextInput } from "#lib/components/ui/index.ts";
  import { ClassNarrativeText, LearningObjectiveStatus, NARRATIVE_DONE_TEXT, ObjectiveView } from "#lib/constants/class-narrative.ts";
  import { SCALE_LABEL } from "#lib/constants/class-report.ts";
  import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { confirm } from "#lib/stores/confirm.svelte.ts";
  import { monthLabel } from "#lib/utils/class-report.ts";
  import { readsOnly, unitStatus } from "#lib/utils/class-narrative-sections.ts";
  import { completeObjectives } from "#lib/utils/class-narrative-grid.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

  // A monthly subject in the workspace: its name and month with Save and Done, the objectives, then the level of each student. Who only reads it sees
  // each objective with how the class stands at it, as on the reader of the tracker.
  let { state: narrativeState, subject, nav }: { state: ClassNarrativeState; subject: NarrativeSubject; nav?: Snippet } = $props();

  // The page keys the sheet by subject, so the selection lives as long as the subject is open.
  const grid = untrack(() => new ObjectiveGridState(narrativeState, subject.subject_id));
  const activeSubject = $derived(narrativeState.subjectView(subject));
  const disabled = $derived(!subject.can_write || activeSubject.done);
  const reader = $derived(readsOnly(subject));
  const complete = $derived(completeObjectives(narrativeState.draft(subject.subject_id), narrativeState.studentsFor(subject.subject_id)));
  const tabs = $derived([
    { value: ObjectiveView.OBJECTIVES, label: ClassNarrativeText.TAB_OBJECTIVES, count: grid.objectives.length },
    { value: ObjectiveView.LEVELS, label: ClassNarrativeText.TAB_LEVELS, dot: !disabled && complete.complete < complete.total },
  ]);
  const missing = $derived(subject.can_write && !activeSubject.done && subject.version > 0 ? narrativeState.doneProblems(subject.subject_id) : []);
  const writers = $derived(subject.writers.map((writer) => writer.name).join(", "));
  const gradeScope = $derived(subject.grades && subject.grades.length > 0 ? `${ClassNarrativeText.APPLIES_TO} ${subject.grades.map((grade) => grade.name).join(", ")}` : "");
  const kicker = $derived([ClassNarrativeText.OBJECTIVES, gradeScope, subject.scale ? SCALE_LABEL[subject.scale] : "", writers ? `${ClassNarrativeText.WRITTEN_BY} ${writers}` : ""].filter(Boolean).join(" · "));
  const title = $derived(narrativeState.title(subject.subject_id));
  const markNoObjectives = async () => {
    if (!(await confirm.ask({ title: ClassNarrativeText.NO_LEARNING_OBJECTIVES_TITLE, message: ClassNarrativeText.NO_LEARNING_OBJECTIVES_MESSAGE, confirmLabel: ClassNarrativeText.NO_LEARNING_OBJECTIVES, cancelLabel: ClassNarrativeText.LEARNING_OBJECTIVE_CANCEL }))) return;
    await narrativeState.markLearningObjectivesNotApplicable(subject.subject_id);
  };
</script>

{#snippet objectiveTabs()}
  {#if subject.is_religion_subject && (subject.religions ?? []).length > 0}
    <TabList id="religion-view-{subject.subject_id}" label="Religion" tabs={subject.religions!.map((religion) => ({ value: religion.code, label: religion.name, count: religion.student_ids.length }))} value={narrativeState.religionOf(subject.subject_id)?.code ?? subject.religions?.[0]?.code ?? ""} onchange={(value) => narrativeState.selectReligion(subject.subject_id, value)} />
  {/if}
  <TabList id="objective-view-{subject.subject_id}" label={ClassNarrativeText.SUBJECT_PARTS} {tabs} value={grid.view} onchange={(value) => grid.setView(value)} />
{/snippet}

{#snippet readerTabs()}
  {#if subject.is_religion_subject && (subject.religions ?? []).length > 0}
    <TabList id="religion-reader-view-{subject.subject_id}" label="Religion" tabs={subject.religions!.map((religion) => ({ value: religion.code, label: religion.name, count: religion.student_ids.length }))} value={narrativeState.religionOf(subject.subject_id)?.code ?? subject.religions?.[0]?.code ?? ""} onchange={(value) => narrativeState.selectReligion(subject.subject_id, value)} />
  {/if}
{/snippet}

<NarrativeSheetFrame id="narrative-{subject.subject_id}" {kicker} title={title} month={monthLabel(narrativeState.month)} status={unitStatus(subject)} tabRow={reader ? readerTabs : objectiveTabs}>
  {#snippet actions()}
    {#if narrativeState.narrative && narrativeState.narrative.grades.length > 1}<Select id="narrative-{subject.subject_id}-grade" label={ClassNarrativeText.GRADE_SCOPE} hideLabel options={narrativeState.gradeOptions} value={narrativeState.gradeScopeId ?? ""} onchange={(value) => void narrativeState.selectGrade(value)} />{/if}
    {@render nav?.()}
    {#if subject.can_write && !subject.done}<IconButton label={ClassNarrativeText.LEARNING_OBJECTIVE_REMOVE} icon={Trash2} variant={ButtonVariant.OUTLINE} disabled={narrativeState.working || subject.version === 0} onclick={() => void narrativeState.removeLearningObjective(subject.subject_id)} />{/if}
    {#if narrativeState.canMarkLearningObjectivesNotApplicable(subject.subject_id)}<Button label={ClassNarrativeText.NO_LEARNING_OBJECTIVES} variant={ButtonVariant.OUTLINE} disabled={narrativeState.working} onclick={() => void markNoObjectives()} />{/if}
    <NarrativeUnitActions state={narrativeState} unitKey={subject.subject_id} unit={activeSubject} doneLabel={ClassNarrativeText.MARK_DONE} />
  {/snippet}
  {#snippet main()}
    <NarrativeRevisionNotice {narrativeState} subjectId={subject.subject_id} canResolve={subject.can_write} />
    {#if !reader && subject.learning_objective_source === "CUSTOM"}
      <div class="title-editor"><TextInput id="learning-objective-title-{subject.subject_id}" label={ClassNarrativeText.LEARNING_OBJECTIVE_TITLE} value={title} maxlength={LIMITS.LEARNING_OBJECTIVE_TITLE_MAX} showCount disabled={disabled} oninput={(value) => narrativeState.setTitle(subject.subject_id, value)} /></div>
    {/if}
    {#if activeSubject.learning_objective_status === LearningObjectiveStatus.NOT_APPLICABLE}
      <div class="not-applicable" role="status">
        <p>{ClassNarrativeText.NO_LEARNING_OBJECTIVES_STATUS}</p>
      </div>
    {:else if reader}
      <div class="content"><NarrativeObjectiveReader subject={activeSubject} students={narrativeState.studentsFor(subject.subject_id)} bare /></div>
    {:else}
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

  .title-editor {
    padding: var(--space-5) var(--space-6) 0;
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

  .not-applicable {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: var(--space-5) var(--space-6) var(--space-6);
    padding: var(--space-4);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);

    p {
      margin: 0;
    }
  }

</style>
