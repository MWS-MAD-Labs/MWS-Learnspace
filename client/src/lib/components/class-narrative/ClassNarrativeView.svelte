<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
  import NarrativeRevisionDialog from "#lib/components/class-narrative/NarrativeRevisionDialog.svelte";
  import NarrativeSubjectCard from "#lib/components/class-narrative/NarrativeSubjectCard.svelte";
  import NarrativeSubjectSheet from "#lib/components/class-narrative/NarrativeSubjectSheet.svelte";
  import NarrativeEventAdd from "#lib/components/class-narrative/NarrativeEventAdd.svelte";
  import NarrativeLearningObjectiveAdd from "#lib/components/class-narrative/NarrativeLearningObjectiveAdd.svelte";
  import NarrativeEventSheet from "#lib/components/class-narrative/NarrativeEventSheet.svelte";
  import NarrativeEditsSheet from "#lib/components/class-narrative/NarrativeEditsSheet.svelte";
  import NarrativePhotosSheet from "#lib/components/class-narrative/NarrativePhotosSheet.svelte";
  import NarrativePhotoRevisionDialog from "#lib/components/class-narrative/NarrativePhotoRevisionDialog.svelte";
  import { photoStudentsOf, pickPhotoStudent } from "#lib/utils/narrative-photos.ts";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import { ChevronLeft, ChevronRight, Plus } from "@lucide/svelte";
  import { Button, EmptyState, ErrorState, IconButton, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, EDITS_KEY, HomeroomSummarySection, PHOTOS_KEY, eventKey, eventOfKey, NarrativeReaderText, NARRATIVE_PART_LABEL, NarrativeKind, PERIOD_PARTS, SUMMARY_KEY, SUMMARY_LEVELS_KEY, SUMMARY_PARTS, isPeriodKind, type NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
  import { classNarrativeRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { revisionLabel } from "#lib/utils/class-narrative.ts";
  import { homeroomLevelTabs, isSummaryKey, levelOfSummaryKey, neighbours, showsExcellence, visibleSections, reviewBeside, pickSection, sectionOptions, sectionsOf, sectionUnit, showsSections, subjectPagesOf, summaryPagesOf } from "#lib/utils/class-narrative-sections.ts";

  // The narrative of one report of a class, written and reviewed in the Narrative look of the tab of its report: the sections on the left, the sheet of the
  // one open, and the review beside. The period is the one of the tab; `key` is its month, or its semester for a Mid Semester or Semester report.
  let { state, classId, kind, key, periodLabel = "" }: { state: ClassNarrativeState; classId: string; kind: NarrativeKind; key: string; periodLabel?: string } = $props();
  const period = $derived(isPeriodKind(kind));
  const edits = $derived(new ClassNarrativeEditsState(classId, key, state));
  const loaded = $derived(state?.narrative != null);
  // The pages of the summary follow its draft, so a level added before Save has its page at once.
  // The Photos section: every student with the photos the report needs, one of them open.
  const photoStudents = $derived(photoStudentsOf(state.overview));
  const photoStudent = $derived(pickPhotoStudent(photoStudents, page.url.searchParams.get("photo_student")));
  const photoSection = $derived({ done: state.narrative?.photos_done === true, started: photoStudents.some((row) => row.have > 0) });
  const sections = $derived(state?.narrative ? sectionsOf(state.narrative, summaryPagesOf(state.draft(SUMMARY_KEY), state.students), edits?.rows.length ?? 0, period ? subjectPagesOf(state.narrative, (id) => state.draft(id), state.students) : undefined, photoSection, kind) : []);
  const wanted = $derived(page.url.searchParams.get("section"));
  const active = $derived(pickSection(sections, wanted));
  const summaryTabs = $derived(state.narrative?.summary ? homeroomLevelTabs(state.draft(SUMMARY_KEY), state.studentsFor(SUMMARY_KEY), state.scale, state.narrative.summary.can_write) : []);
  const summaryLevel = $derived(active === SUMMARY_LEVELS_KEY ? levelOfSummaryKey(summaryTabs.find((tab) => tab.value === wanted)?.value ?? summaryTabs[0]?.value ?? "") : levelOfSummaryKey(active));
  const summarySection = $derived(active === SUMMARY_LEVELS_KEY ? HomeroomSummarySection.LEVELS : active === SUMMARY_KEY && state.narrative?.summary?.focus_done !== undefined ? HomeroomSummarySection.FOCUS : undefined);
  const around = $derived(neighbours(sections, active));
  const listed = $derived(state ? visibleSections(sections, state.expanded, active) : sections);
  const beside = $derived(state?.narrative ? reviewBeside(state.narrative, active) : false);
  // A page of a subject: the subject, and the level for a level page of a Mid Semester or Semester one.
  const activeUnit = $derived(sectionUnit(active));
  const activeSubject = $derived(state?.narrative?.subjects.find((row) => row.subject_id === activeUnit.unit));
  const activeEvent = $derived(state?.narrative?.events.find((row) => row.id === eventOfKey(active)));
  const revisionOptions = $derived.by(() => {
    const options: { value: string; label: string; target: NarrativeRevisionTarget }[] = [];
    const summary = state?.narrative?.summary;
    if (summary) {
      options.push({ value: SUMMARY_KEY, label: ClassNarrativeText.FOCUS, target: { scope: "SUMMARY" } });
      for (const group of summary.groups) {
        const writtenParts = SUMMARY_PARTS.filter((part) => group.texts[part]?.trim() !== "");
        for (const part of writtenParts) options.push({ value: `summary-${group.level}-${part}`, label: `Summary · Level ${group.level} · ${NARRATIVE_PART_LABEL[part]}`, target: { scope: "SUMMARY_PART", level: group.level, part } });
      }
    }
    for (const event of state?.narrative?.events ?? []) options.push({ value: `event-${event.id}`, label: `Excellence · ${event.title}`, target: { scope: "EVENT", event_id: event.id } });
    for (const subject of state?.narrative?.subjects ?? []) {
      options.push({ value: `subject-${subject.subject_id}`, label: subject.subject_name, target: { scope: "SUBJECT", subject_id: subject.subject_id } });
      if (period)
        for (const group of subject.groups)
          for (const part of PERIOD_PARTS.filter((value) => (group.texts[value] ?? "").trim() !== ""))
            options.push({ value: `subject-${subject.subject_id}-${group.level}-${part}`, label: `${subject.subject_name} · Level ${group.level} · ${NARRATIVE_PART_LABEL[part]}`, target: { scope: "SUBJECT_PART", subject_id: subject.subject_id, level: group.level, part } });
    }
    return options;
  });
  const revisionTargetForActive = $derived.by((): NarrativeRevisionTarget => {
    if (active === PHOTOS_KEY) return photoStudent ? { scope: "PHOTO", student_id: photoStudent } : { scope: "GENERAL" };
    if (active === SUMMARY_KEY) return { scope: "SUMMARY" };
    if (activeEvent) return { scope: "EVENT", event_id: activeEvent.id };
    const level = summaryLevel;
    if (level !== null) {
      const group = state?.narrative?.summary?.groups.find((row) => row.level === level);
      const part = group && SUMMARY_PARTS.find((value) => group.texts[value]?.trim() !== "");
      return { scope: "SUMMARY_PART", level, part: part ?? SUMMARY_PARTS[0] };
    }
    if (activeSubject && activeUnit.level !== null) {
      const group = activeSubject.groups.find((row) => row.level === activeUnit.level);
      const part = group && PERIOD_PARTS.find((value) => (group.texts[value] ?? "").trim() !== "");
      if (part) return { scope: "SUBJECT_PART", subject_id: activeSubject.subject_id, level: activeUnit.level, part };
    }
    return activeSubject ? { scope: "SUBJECT", subject_id: activeSubject.subject_id } : { scope: "SUMMARY" };
  });
  const revisionSourceTextForActive = $derived.by(() => {
    if (!state) return "";
    if (active === SUMMARY_KEY) return state.draft(SUMMARY_KEY).focus;
    if (activeEvent) return state.eventDraft(activeEvent.id).text;
    const level = summaryLevel;
    if (level !== null) {
      const group = state.draft(SUMMARY_KEY).groups.find((row) => row.level === level);
      const part = revisionTargetForActive.part;
      return part ? group?.texts[part] ?? "" : "";
    }
    if (activeSubject && revisionTargetForActive.scope === "SUBJECT_PART" && revisionTargetForActive.part) {
      return state.draft(activeSubject.subject_id).groups.find((row) => row.level === activeUnit.level)?.texts[revisionTargetForActive.part] ?? "";
    }
    return activeSubject ? state.draft(activeSubject.subject_id).focus : "";
  });
  const decisionLabel = $derived(state?.revisionItems.length ? ClassNarrativeText.SEND : state?.decisionAction ?? ClassNarrativeText.APPROVE);
  const open = (section: string) => void goto(classNarrativeRoute(classId, { kind, ...(period ? { semester: key } : { month: key }), section }), { replaceState: true });
  const openPhotoStudent = (id: string) => void goto(classNarrativeRoute(classId, { kind, ...(period ? { semester: key } : { month: key }), section: PHOTOS_KEY, photo_student: id }), { replaceState: true });

  $effect(() => {
    const current = edits;
    if (current && loaded) untrack(() => void current.load());
  });
</script>

{#snippet steps()}
  {#if showsSections(sections)}
    <IconButton label={ClassNarrativeText.PREVIOUS} icon={ChevronLeft} variant={ButtonVariant.OUTLINE} disabled={around.previous === null} onclick={() => around.previous !== null && open(around.previous)} />
    <IconButton label={ClassNarrativeText.NEXT} icon={ChevronRight} variant={ButtonVariant.OUTLINE} disabled={around.next === null} onclick={() => around.next !== null && open(around.next)} />
  {/if}
  <!-- Who decides does it from the section being read. -->
  {#if state?.narrative?.can_decide}
    <Button label={NarrativeReaderText.REVISE} title={ClassNarrativeText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.working} onclick={() => state.openRevision(revisionTargetForActive, revisionSourceTextForActive)} />
    <Button label={decisionLabel} title={state.decisionHint || undefined} disabled={state.working || state.decisionBlocked} loading={state.working} onclick={() => void state.approve()} />
  {:else if state?.narrative?.teaches_class}
    <span class="teaches">{ClassNarrativeText.TEACHES_CLASS}</span>
  {/if}
{/snippet}

{#snippet addEvent()}
  <IconButton label={ClassNarrativeText.EVENT_ADD} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!state?.canAddEvent} onclick={() => state && (state.addingEvent = true)} />
{/snippet}

{#snippet addLearningObjective()}
  <IconButton label={ClassNarrativeText.LEARNING_OBJECTIVE_ADD} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!state?.canAddLearningObjective} onclick={() => state && (state.addingLearningObjective = true)} />
{/snippet}

{#snippet review()}
  {#if state?.narrative}
    <NarrativeReviewPanel {state} {beside} />
  {/if}
{/snippet}

{#if state.status === LoadStatus.LOADING && !state.narrative}
  <InlineLoader label={ClassNarrativeText.LOADING} />
  {:else if state.status !== LoadStatus.OK || !state.narrative}
    <ErrorState title={ClassNarrativeText.FAILED} onretry={() => void state.load()} />
  {:else if period && state.narrative.subjects.length === 0}
    <EmptyState title={ClassNarrativeText.NO_SUBJECTS} />
  {:else}
    <div class="layout" class:beside>
      <div class="workspace" class:single={!showsSections(sections)}>
        {#if showsSections(sections)}
          <div class="rail">
            <NarrativeSectionList sections={listed} {active} onpick={open} expanded={state.expanded} ontoggle={(id) => state.toggleLevels(id)} defaultGroup={period ? ClassNarrativeText.SUBJECTS : ClassNarrativeText.OBJECTIVES} defaultAction={!period && state.narrative.can_add_learning_objective ? addLearningObjective : undefined} extra={showsExcellence(state.narrative) ? { group: ClassNarrativeText.EXCELLENCE, empty: ClassNarrativeText.EVENTS_NONE, before: ClassNarrativeText.EDITS_GROUP, action: state.narrative.can_add_event ? addEvent : undefined } : undefined} />
          </div>
          <div class="picker">
            <Select id="narrative-section" label={ClassNarrativeText.SECTION} hideLabel options={sectionOptions(sections)} value={active} onchange={open} />
            {#if state.narrative.can_add_event}{@render addEvent()}{/if}
            {#if state.narrative.can_add_learning_objective}{@render addLearningObjective()}{/if}
          </div>
        {/if}
        <div class="editor">
          {#if isSummaryKey(active) && state.narrative.summary}
            <NarrativeSummarySheet {state} summary={state.narrative.summary} level={summaryLevel} section={summarySection} tabs={summaryTabs} onlevel={open} nav={steps} />
          {:else if active === PHOTOS_KEY}
            <NarrativePhotosSheet {state} {classId} {kind} {key} {periodLabel} students={photoStudents} studentId={photoStudent} onstudent={openPhotoStudent} nav={steps} />
          {:else if active === EDITS_KEY && edits}
            <NarrativeEditsSheet {state} {edits} nav={steps} />
          {:else if activeEvent}
            {#key activeEvent.id}<NarrativeEventSheet {state} event={activeEvent} period={periodLabel} nav={steps} onremoved={() => open("")} />{/key}
          {:else if activeSubject && period}
            {#key active}<NarrativeSubjectSheet {state} subject={activeSubject} level={activeUnit.level} period={periodLabel} nav={steps} />{/key}
          {:else if activeSubject}
            {#key activeSubject.subject_id}<NarrativeSubjectCard {state} subject={activeSubject} nav={steps} />{/key}
          {/if}
        </div>
      </div>
      {@render review()}
    </div>
  {/if}

{#if state}
{#if state.narrative?.can_add_event}<NarrativeEventAdd {state} bind:open={state.addingEvent} onadded={(id) => open(eventKey(id))} />{/if}
{#if state.narrative?.can_add_learning_objective}<NarrativeLearningObjectiveAdd {state} bind:open={state.addingLearningObjective} onadded={(id) => open(id)} />{/if}
<NarrativeRevisionDialog
  id="narrative-revision"
  open={state.asking && !state.askingPhoto}
  options={revisionOptions}
  target={state.revisionTarget}
  comment={state.comment}
  selectedText={state.revisionSelectedText}
  items={state.revisionItems.map((item) => ({ label: revisionLabel(item.target, state.narrative?.subjects ?? [], state.narrative?.events ?? [], [], state.students), comment: item.comment }))}
  maxLength={state.maxComment}
  refusal={state.refusal}
  saving={state.working}
  canSubmit={state.canRequestRevision}
  canSend={state.canRequestRevision || state.revisionItems.length > 0}
  onTarget={(value) => state.setRevisionTarget(value)}
  onSelectedText={(value) => state.setRevisionSelectedText(value)}
  onComment={(value) => state.setComment(value)}
  onAdd={() => state.addRevision()}
  onSubmit={() => state.saveRevisionDraft()}
  onClose={() => state.closeRevision()}
/>
<NarrativePhotoRevisionDialog {state} />
{/if}

<style lang="scss">
  .teaches {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }


  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    gap: var(--space-6);
    container-type: inline-size;

    &.beside {
      grid-template-columns: minmax(0, 1fr) minmax(14rem, 17.5rem);
    }

    @include below-desktop {
      &.beside {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  }

  .workspace {
    display: grid;
    grid-template-columns: minmax(11rem, 15rem) minmax(0, 1fr);
    align-items: stretch;
    min-width: 0;
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    &.single {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .rail {
    padding: var(--space-3);
    border-right: 1px solid var(--color-border-subtle);
  }

  .picker {
    display: none;
  }

  .editor {
    min-width: 0;
  }

  @container (max-width: 60rem) {
    .layout.beside {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @include below-desktop {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
    }

    .rail {
      display: none;
    }

    .picker {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      padding: var(--space-4) var(--space-6) 0;

      > :global(:first-child) {
        flex: 1;
        min-width: 0;
      }
    }
  }
</style>
