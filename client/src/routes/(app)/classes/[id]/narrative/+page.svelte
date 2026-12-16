<script lang="ts">
  import NarrativeReturnDialog from "#lib/components/class-narrative/NarrativeReturnDialog.svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
  import NarrativeRevisionDialog from "#lib/components/class-narrative/NarrativeRevisionDialog.svelte";
  import NarrativeSubjectCard from "#lib/components/class-narrative/NarrativeSubjectCard.svelte";
  import NarrativeSubjectSheet from "#lib/components/class-narrative/NarrativeSubjectSheet.svelte";
  import NarrativeEventAdd from "#lib/components/class-narrative/NarrativeEventAdd.svelte";
  import NarrativeEventSheet from "#lib/components/class-narrative/NarrativeEventSheet.svelte";
  import NarrativeEditsSheet from "#lib/components/class-narrative/NarrativeEditsSheet.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import NarrativeReviewPanel from "#lib/components/class-narrative/NarrativeReviewPanel.svelte";
  import { ChevronLeft, ChevronRight, Plus } from "@lucide/svelte";
  import { Badge, Button, EmptyState, ErrorState, IconButton, InlineLoader, Page, SegmentedControl, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, EDITS_KEY, eventKey, eventOfKey, NarrativeReaderText, NARRATIVE_KIND_LABEL, NARRATIVE_PART_LABEL, NARRATIVE_STATUS_LABEL, NarrativeKind, PERIOD_PARTS, SUMMARY_KEY, SUMMARY_PARTS, isPeriodKind, type NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { classNarrativeRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant, IconButtonSize } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { monthLabel, readMonth } from "#lib/utils/class-report.ts";
  import { narrativeMonthOptions, readKind, revisionLabel, waitingFor, withStatus } from "#lib/utils/class-narrative.ts";
  import { isSummaryKey, levelOfSummaryKey, neighbours, showsExcellence, visibleSections, reviewBeside, pickSection, sectionOptions, sectionsOf, sectionUnit, showsSections, subjectPagesOf, summaryPagesOf } from "#lib/utils/class-narrative-sections.ts";

  const classId = $derived(page.params.id ?? "");
  const kind = $derived(readKind(page.url.searchParams.get("kind")));
  const period = $derived(isPeriodKind(kind));
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const asked = $derived(page.url.searchParams.get("semester"));
  // The semesters of a Mid Semester or a Semester report are those the report page offers; reading it makes the report the narrative is written for.
  const semesters = $derived(period ? new MidReportState(classId, schoolToday(), kind as unknown as PeriodKind) : null);
  const key = $derived(period ? (semesters?.status === LoadStatus.OK ? semesters.semesterId : "") : month);
  const state = $derived(key === "" ? null : new ClassNarrativeState(classId, key, kind));
  const edits = $derived(state ? new ClassNarrativeEditsState(classId, key, state) : null);
  const loaded = $derived(state?.narrative != null);
  const months = $derived(narrativeMonthOptions(month, schoolYear.months, readMonth(null)).map((value) => withStatus(value, monthLabel(value), state?.statuses[`${NarrativeKind.MONTHLY}:${value}`])));
  // The pages of the summary follow its draft, so a level added before Save has its page at once.
  const sections = $derived(state?.narrative ? sectionsOf(state.narrative, summaryPagesOf(state.draft(SUMMARY_KEY), state.students), edits?.rows.length ?? 0, period ? subjectPagesOf(state.narrative, (id) => state.draft(id), state.students) : undefined) : []);
  const active = $derived(pickSection(sections, page.url.searchParams.get("section")));
  const around = $derived(neighbours(sections, active));
  const listed = $derived(state ? visibleSections(sections, state.expanded, active) : sections);
  const beside = $derived(state?.narrative ? reviewBeside(state.narrative, active) : false);
  // A page of a subject: the subject, and the level for a level page of a Mid Semester or Semester one.
  const activeUnit = $derived(sectionUnit(active));
  const activeSubject = $derived(state?.narrative?.subjects.find((row) => row.subject_id === activeUnit.unit));
  const activeEvent = $derived(state?.narrative?.events.find((row) => row.id === eventOfKey(active)));
  const periodLabel = $derived(semesters?.semesters.find((row) => row.id === semesters?.semesterId)?.name ?? "");
  const revisionOptions = $derived.by(() => {
    const options: { value: string; label: string; target: NarrativeRevisionTarget }[] = [];
    const summary = state?.narrative?.summary;
    if (summary) {
      options.push({ value: "summary", label: "Homeroom Summary", target: { scope: "SUMMARY" } });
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
    if (active === SUMMARY_KEY) return { scope: "SUMMARY" };
    if (activeEvent) return { scope: "EVENT", event_id: activeEvent.id };
    const level = levelOfSummaryKey(active);
    if (level !== null) {
      const group = state?.narrative?.summary?.groups.find((row) => row.level === level);
      const part = group && SUMMARY_PARTS.find((value) => group.texts[value]?.trim() !== "");
      return part ? { scope: "SUMMARY_PART", level, part } : { scope: "SUMMARY" };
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
    const level = levelOfSummaryKey(active);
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
  const open = (section: string) => void goto(classNarrativeRoute(classId, { kind, ...(period ? { semester: semesters?.semesterId ?? "" } : { month }), section }), { replaceState: true });
  const kinds = Object.values(NarrativeKind).map((value) => ({ value, label: NARRATIVE_KIND_LABEL[value] }));
  const semesterOptions = $derived((semesters?.semesters ?? []).map((row) => withStatus(row.id, row.name, state?.statuses[`${kind}:${row.id}`])));

  $effect(() => {
    void schoolYear.load();
  });
  $effect(() => {
    const current = semesters;
    const wanted = asked;
    if (current) untrack(() => void current.load(wanted));
  });
  $effect(() => {
    const current = edits;
    if (current && loaded) untrack(() => void current.load());
  });
  $effect(() => {
    const current = state;
    if (current) untrack(() => void current.load());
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
  {:else if state?.narrative?.can_return}
    <Button label={ClassNarrativeText.BACK_TO_DRAFT} title={ClassNarrativeText.BACK_TO_DRAFT_TITLE} variant={ButtonVariant.OUTLINE} disabled={state.working} onclick={() => state.openReturn()} />
  {/if}
{/snippet}

{#snippet addEvent()}
  <IconButton label={ClassNarrativeText.EVENT_ADD} icon={Plus} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} disabled={!state?.canAddEvent} onclick={() => state && (state.addingEvent = true)} />
{/snippet}

{#snippet review()}
  {#if state?.narrative}
    <NarrativeReviewPanel {state} {beside} />
  {/if}
{/snippet}

<Page>
  <div class="bar">
    <div class="group">
      <SegmentedControl id="narrative-kind" legend={ClassNarrativeText.KIND} options={kinds} value={kind} onchange={(value) => void goto(classNarrativeRoute(classId, { kind: value }), { replaceState: true })} />
      {#if period}
        <Select id="narrative-semester" label={ClassNarrativeText.SEMESTER} hideLabel options={semesterOptions} value={semesters?.semesterId ?? ""} onchange={(value) => void goto(classNarrativeRoute(classId, { kind, semester: value }), { replaceState: true })} />
      {:else}
        <Select id="narrative-month" label={ClassNarrativeText.MONTH} hideLabel options={months} value={month} onchange={(value) => void goto(classNarrativeRoute(classId, { month: value }), { replaceState: true })} />
      {/if}
    </div>
    {#if state?.narrative}
      <div class="group">
      <Badge label={state.narrative.status ? NARRATIVE_STATUS_LABEL[state.narrative.status] : NARRATIVE_STATUS_LABEL.DRAFT} />
      {#if waitingFor(state.narrative.review)}<span class="muted">{waitingFor(state.narrative.review)}</span>{/if}
      </div>
    {/if}
  </div>

  {#if period && semesters && semesters.status === LoadStatus.OK && semesters.semesters.length === 0}
    <EmptyState title={ClassNarrativeText.NO_SEMESTER} />
  {:else if period && semesters && semesters.status !== LoadStatus.OK}
    {#if semesters.status === LoadStatus.LOADING}<InlineLoader label={ClassNarrativeText.LOADING} />{:else}<ErrorState title={ClassNarrativeText.FAILED} onretry={() => void semesters.load(asked)} />{/if}
  {:else if !state || state.status === LoadStatus.LOADING}
    <InlineLoader label={ClassNarrativeText.LOADING} />
  {:else if state.status !== LoadStatus.OK || !state.narrative}
    <ErrorState title={ClassNarrativeText.FAILED} onretry={() => void state.load()} />
  {:else if state.narrative.subjects.length === 0}
    <EmptyState title={ClassNarrativeText.NO_SUBJECTS} />
  {:else}
    <div class="layout" class:beside>
      <div class="workspace" class:single={!showsSections(sections)}>
        {#if showsSections(sections)}
          <div class="rail">
            <NarrativeSectionList sections={listed} {active} onpick={open} expanded={state.expanded} ontoggle={(id) => state.toggleLevels(id)} extra={showsExcellence(state.narrative) ? { group: ClassNarrativeText.EXCELLENCE, empty: ClassNarrativeText.EVENTS_NONE, before: ClassNarrativeText.EDITS_GROUP, action: state.narrative.can_add_event ? addEvent : undefined } : undefined} />
          </div>
          <div class="picker">
            <Select id="narrative-section" label={ClassNarrativeText.SECTION} hideLabel options={sectionOptions(sections)} value={active} onchange={open} />
            {#if state.narrative.can_add_event}{@render addEvent()}{/if}
          </div>
        {/if}
        <div class="editor">
          {#if isSummaryKey(active) && state.narrative.summary}
            <NarrativeSummarySheet {state} summary={state.narrative.summary} level={levelOfSummaryKey(active)} nav={steps} />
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
</Page>

{#if state}
{#if state.narrative?.can_add_event}<NarrativeEventAdd {state} bind:open={state.addingEvent} onadded={(id) => open(eventKey(id))} />{/if}
<NarrativeRevisionDialog
  id="narrative-revision"
  open={state.asking}
  options={revisionOptions}
  target={state.revisionTarget}
  comment={state.comment}
  selectedText={state.revisionSelectedText}
  items={state.revisionItems.map((item) => ({ label: revisionLabel(item.target, state.narrative?.subjects ?? [], state.narrative?.events ?? []), comment: item.comment }))}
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
{/if}

{#if state}<NarrativeReturnDialog {state} />{/if}

<style lang="scss">

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3) var(--space-6);
  }

  .group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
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
