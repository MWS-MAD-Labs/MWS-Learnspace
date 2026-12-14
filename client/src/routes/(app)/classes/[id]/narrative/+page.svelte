<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
  import NarrativeRevisionDialog from "#lib/components/class-narrative/NarrativeRevisionDialog.svelte";
  import NarrativeSubjectCard from "#lib/components/class-narrative/NarrativeSubjectCard.svelte";
  import NarrativeEditsSheet from "#lib/components/class-narrative/NarrativeEditsSheet.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import NarrativeWordsDialog from "#lib/components/class-narrative/NarrativeWordsDialog.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Badge, Button, EmptyState, ErrorState, IconButton, InlineLoader, Page, SegmentedControl, Select, StepList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, EDITS_KEY, NarrativeReaderText, NARRATIVE_KIND_LABEL, NARRATIVE_PART_LABEL, NARRATIVE_STATUS_LABEL, NarrativeKind, NarrativeStatus, PERIOD_PARTS, SUMMARY_KEY, SUMMARY_PARTS, isPeriodKind, type NarrativeRevisionTarget } from "#lib/constants/class-narrative.ts";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { classNarrativeRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { monthLabel, readMonth } from "#lib/utils/class-report.ts";
  import { narrativeMonths, narrativeSteps, narrativeTrail, readKind, waitingFor, withStatus } from "#lib/utils/class-narrative.ts";
  import { isSummaryKey, levelOfSummaryKey, neighbours, reviewBeside, pickSection, sectionOptions, sectionsOf, showsSections, showsWords, summaryPagesOf } from "#lib/utils/class-narrative-sections.ts";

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
  const months = $derived(narrativeMonths(month).map((value) => withStatus(value, monthLabel(value), state?.statuses[`${NarrativeKind.MONTHLY}:${value}`])));
  // The pages of the summary follow its draft, so a level added before Save has its page at once.
  const sections = $derived(state?.narrative ? sectionsOf(state.narrative, summaryPagesOf(state.draft(SUMMARY_KEY), state.students), edits?.rows.length ?? 0) : []);
  const active = $derived(pickSection(sections, page.url.searchParams.get("section")));
  const around = $derived(neighbours(sections, active));
  const beside = $derived(state?.narrative ? reviewBeside(state.narrative, active, period) : false);
  const activeSubject = $derived(state?.narrative?.subjects.find((row) => row.subject_id === active));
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
    for (const subject of state?.narrative?.subjects ?? []) {
      options.push({ value: `subject-${subject.subject_id}`, label: subject.subject_name, target: { scope: "SUBJECT", subject_id: subject.subject_id } });
      if (period) for (const part of PERIOD_PARTS) options.push({ value: `subject-${subject.subject_id}-${part}`, label: `${subject.subject_name} · ${NARRATIVE_PART_LABEL[part]}`, target: { scope: "SUBJECT_PART", subject_id: subject.subject_id, part } });
    }
    return options;
  });
  const revisionTargetForActive = $derived.by((): NarrativeRevisionTarget => {
    if (active === SUMMARY_KEY) return { scope: "SUMMARY" };
    const level = levelOfSummaryKey(active);
    if (level !== null) {
      const group = state?.narrative?.summary?.groups.find((row) => row.level === level);
      const part = group && SUMMARY_PARTS.find((value) => group.texts[value]?.trim() !== "");
      return part ? { scope: "SUMMARY_PART", level, part } : { scope: "SUMMARY" };
    }
    return activeSubject ? { scope: "SUBJECT", subject_id: activeSubject.subject_id } : { scope: "SUMMARY" };
  });
  const revisionSourceTextForActive = $derived.by(() => {
    if (!state) return "";
    if (active === SUMMARY_KEY) return state.draft(SUMMARY_KEY).focus;
    const level = levelOfSummaryKey(active);
    if (level !== null) {
      const group = state.draft(SUMMARY_KEY).groups.find((row) => row.level === level);
      const part = revisionTargetForActive.part;
      return part ? group?.texts[part] ?? "" : "";
    }
    return activeSubject ? state.draft(activeSubject.subject_id).focus : "";
  });
  const revisionLabel = (target: NarrativeRevisionTarget) => {
    if (target.scope === "SUMMARY") return "Homeroom Summary";
    if (target.scope === "SUMMARY_PART") return `Summary · Level ${target.level ?? ""} · ${target.part ? NARRATIVE_PART_LABEL[target.part] : "Point"}`;
    const subject = state.narrative?.subjects.find((row) => row.subject_id === target.subject_id)?.subject_name ?? "Subject";
    return target.scope === "SUBJECT_PART" && target.part ? `${subject} · ${NARRATIVE_PART_LABEL[target.part]}` : subject;
  };
  const reviewTargets = (review: (typeof state.reviews)[number]) => review.targets ?? (review.target ? [review.target] : []);
  const decisionLabel = $derived(state?.revisionItems.length ? ClassNarrativeText.SEND : state?.decisionAction ?? ClassNarrativeText.APPROVE);
  const open = (section: string) => void goto(classNarrativeRoute(classId, { kind, ...(period ? { semester: semesters?.semesterId ?? "" } : { month }), section }), { replaceState: true });
  const kinds = Object.values(NarrativeKind).map((value) => ({ value, label: NARRATIVE_KIND_LABEL[value] }));
  const semesterOptions = $derived((semesters?.semesters ?? []).map((row) => withStatus(row.id, row.name, state?.statuses[`${kind}:${row.id}`])));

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
    <Button label={decisionLabel} disabled={state.working} loading={state.working} onclick={() => void state.approve()} />
  {/if}
{/snippet}

{#snippet review()}
  {#if state?.narrative}
    <aside class="review" aria-label={NarrativeReaderText.REVIEW}>
      {#if beside}<p class="progress">{state.progress.done} of {state.progress.total} {ClassNarrativeText.REQUIRED_PROGRESS}</p>{/if}
      <section aria-labelledby="narrative-next">
        <h3 id="narrative-next">{ClassNarrativeText.NEXT_TITLE}</h3>
        <StepList steps={narrativeSteps(state.narrative, state.reviews)} label={ClassNarrativeText.NEXT_CAPTION} />
      </section>
      <section aria-labelledby="narrative-trail">
        <h3 id="narrative-trail">{ClassNarrativeText.TRAIL}</h3>
        <ReviewTrail steps={narrativeTrail(state.reviews)} empty={ClassNarrativeText.TRAIL_NONE} />
      </section>
      {#if state.reviews.some((review) => review.target)}
        <section class="revision-notices" aria-labelledby="narrative-revisions">
          <h3 id="narrative-revisions">Targeted revisions</h3>
          {#each state.reviews.filter((review) => reviewTargets(review).length > 0) as review (review.created_at)}
            {#each reviewTargets(review) as target, targetIndex (review.created_at + targetIndex)}
              <div class="revision-notice">
                <strong>{revisionLabel(target)}</strong>
                {#if target.selected_text}<q>{target.selected_text}</q>{/if}
                <span>{review.comment}</span>
              </div>
            {/each}
          {/each}
        </section>
      {/if}
    </aside>
  {/if}
{/snippet}

{#snippet words()}
  <NarrativeWordsDialog />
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
      {#if state.narrative.status === null || state.narrative.status === NarrativeStatus.DRAFT || state.narrative.status === NarrativeStatus.REVISION_REQUESTED}
        <span class="muted">{state.progress.done} of {state.progress.total} {ClassNarrativeText.REQUIRED_PROGRESS}</span>
      {/if}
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
          <div class="rail"><NarrativeSectionList {sections} {active} onpick={open} /></div>
          <div class="picker"><Select id="narrative-section" label={ClassNarrativeText.SECTION} hideLabel options={sectionOptions(sections)} value={active} onchange={open} /></div>
        {/if}
        <div class="editor">
          {#if isSummaryKey(active) && state.narrative.summary}
            <NarrativeSummarySheet {state} summary={state.narrative.summary} level={levelOfSummaryKey(active)} nav={steps} workflow={!beside} />
          {:else if active === EDITS_KEY && edits}
            <NarrativeEditsSheet {state} {edits} nav={steps} />
          {:else if activeSubject}
            {#key activeSubject.subject_id}<NarrativeSubjectCard {state} subject={activeSubject} nav={steps} aside={showsWords(active, period, activeSubject.can_write) ? words : undefined} />{/key}
          {/if}
        </div>
      </div>
      {@render review()}
    </div>
  {/if}
</Page>

{#if state}
<NarrativeRevisionDialog
  id="narrative-revision"
  open={state.asking}
  options={revisionOptions}
  target={state.revisionTarget}
  comment={state.comment}
  selectedText={state.revisionSelectedText}
  items={state.revisionItems.map((item) => ({ label: revisionLabel(item.target), comment: item.comment }))}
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

  .revision-notices {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    border: 1px solid var(--color-danger);
    border-radius: var(--radius-md);
    background: var(--color-danger-soft);
    max-height: 24rem;
    overflow-y: auto;
  }

  .revision-notices h3 { margin: 0; font-size: var(--text-sm); }
  .revision-notice { display: flex; flex-direction: column; gap: var(--space-1); font-size: var(--text-sm); }
  .revision-notice q { color: var(--color-danger); }

  .layout {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    gap: var(--space-6);

    &.beside {
      grid-template-columns: minmax(0, 1fr) 17.5rem;
    }

    @include below-desktop {
      &.beside {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  }

  .workspace {
    display: grid;
    grid-template-columns: 15rem minmax(0, 1fr);
    align-items: stretch;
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

  @include below-desktop {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
    }

    .rail {
      display: none;
    }

    .picker {
      display: block;
      padding: var(--space-4) var(--space-6) 0;
    }
  }

  .review {
    display: flex;
    flex-direction: column;
    gap: var(--space-5);
    padding: var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    section + section {
      padding-top: var(--space-4);
      border-top: 1px solid var(--color-border-subtle);
    }
  }

  .progress {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }

  h3 {
    margin: 0 0 var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
