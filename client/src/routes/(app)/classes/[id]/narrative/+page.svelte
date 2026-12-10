<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
  import NarrativeSubjectCard from "#lib/components/class-narrative/NarrativeSubjectCard.svelte";
  import NarrativeEditsSheet from "#lib/components/class-narrative/NarrativeEditsSheet.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import NarrativeWordsDialog from "#lib/components/class-narrative/NarrativeWordsDialog.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { Badge, Button, EmptyState, ErrorState, IconButton, InlineLoader, Page, SegmentedControl, Select, StepList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, EDITS_KEY, NarrativeReaderText, NARRATIVE_KIND_LABEL, NARRATIVE_STATUS_LABEL, NarrativeKind, NarrativeStatus, SUMMARY_KEY, isPeriodKind } from "#lib/constants/class-narrative.ts";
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
    <Button label={NarrativeReaderText.REVISE} title={ClassNarrativeText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.working} onclick={() => state.openRevision()} />
    <Button label={NarrativeReaderText.APPROVE} disabled={state.working} loading={state.working} onclick={() => void state.approve()} />
  {/if}
{/snippet}

{#snippet review()}
  {#if state?.narrative}
    <aside class="review" aria-label={NarrativeReaderText.REVIEW}>
      <section aria-labelledby="narrative-next">
        <h3 id="narrative-next">{ClassNarrativeText.NEXT_TITLE}</h3>
        <StepList steps={narrativeSteps(state.narrative, state.reviews)} label={ClassNarrativeText.NEXT_CAPTION} />
      </section>
      <section aria-labelledby="narrative-trail">
        <h3 id="narrative-trail">{ClassNarrativeText.TRAIL}</h3>
        <ReviewTrail steps={narrativeTrail(state.reviews)} empty={ClassNarrativeText.TRAIL_NONE} />
      </section>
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
      {#if state.narrative.status === null || state.narrative.status === NarrativeStatus.DRAFT || state.narrative.status === NarrativeStatus.REVISION_REQUESTED}<span class="muted">{state.progress.done}/{state.progress.total} {ClassNarrativeText.PROGRESS}</span>{/if}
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
            <NarrativeSummarySheet {state} summary={state.narrative.summary} level={levelOfSummaryKey(active)} nav={steps} aside={showsWords(active, period, state.narrative.summary.can_write) ? words : undefined} onopen={open} />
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
<RevisionDialog
  id="narrative-revision"
  title={ClassNarrativeText.REVISION_TITLE}
  commentLabel={ClassNarrativeText.COMMENT_LABEL}
  closeLabel={ClassNarrativeText.CLOSE}
  confirmLabel={ClassNarrativeText.CONFIRM_REVISION}
  open={state.asking}
  comment={state.comment}
  maxLength={state.maxComment}
  refusal={state.refusal}
  saving={state.working}
  canSubmit={state.canRequestRevision}
  oncomment={(value) => state.setComment(value)}
  onsubmit={() => void state.requestRevision()}
  onclose={() => state.closeRevision()}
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

  h3 {
    margin: 0 0 var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
