<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeObjectiveReader from "#lib/components/class-narrative/NarrativeObjectiveReader.svelte";
  import NarrativeRevisionList from "#lib/components/class-narrative/NarrativeRevisionList.svelte";
  import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
  import NarrativeSubjectSheet from "#lib/components/class-narrative/NarrativeSubjectSheet.svelte";
  import NarrativeSummarySheet from "#lib/components/class-narrative/NarrativeSummarySheet.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { Button, EmptyState, ErrorState, InlineLoader, Page, PageHeader, PeriodStepper, StepList } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, NARRATIVE_KIND_LABEL, NarrativeReaderText, SUMMARY_KEY, isPeriodKind } from "#lib/constants/class-narrative.ts";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { Route, classNarrativeReaderRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { NarrativeReaderState } from "#lib/stores/narrative-reader.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { monthLabel, readMonth } from "#lib/utils/class-report.ts";
  import { monthlyMonth } from "#lib/utils/school-date.ts";
  import { narrativeSteps, narrativeTrail, readKind } from "#lib/utils/class-narrative.ts";
  import { isSummaryKey, levelOfSummaryKey, pickSection, sectionsOf, sectionUnit, subjectPagesOf, summaryPagesOf } from "#lib/utils/class-narrative-sections.ts";
  import { canTrackReports } from "#lib/utils/report-tracker.ts";

  // The narrative of one class as a reviewer reads it, from the tracker: the sections on the left, the one open in the middle, what happens next and the trail on
  // the right, and the arrows to the other classes still waiting for the person.
  const classId = $derived(page.params.id ?? "");
  const kind = $derived(readKind(page.url.searchParams.get("kind")));
  const period = $derived(isPeriodKind(kind));
  // Monthly report months depend on the active school's calendar. Do not let the first render ask for a period month before that calendar is loaded.
  const requestedMonth = $derived(readMonth(page.url.searchParams.get("month")));
  const month = $derived(period || schoolYear.loaded ? monthlyMonth(requestedMonth, schoolYear.periodMonths) : "");
  const asked = $derived(page.url.searchParams.get("semester"));
  const semesters = $derived(period ? new MidReportState(classId, schoolToday(), kind as unknown as PeriodKind) : null);
  const key = $derived(period ? (semesters?.status === LoadStatus.OK ? semesters.semesterId : "") : month);
  const state = $derived(key === "" ? null : new ClassNarrativeState(classId, key, kind));
  const reader = $derived(new NarrativeReaderState(classId, kind, month));
  const allowed = $derived(canTrackReports(session.user?.permissions ?? []));

  const sections = $derived(state?.narrative ? sectionsOf(state.narrative, summaryPagesOf(state.draft(SUMMARY_KEY), state.students), undefined, period ? subjectPagesOf(state.narrative, (id) => state.draft(id), state.students) : undefined) : []);
  const active = $derived(pickSection(sections, page.url.searchParams.get("section")));
  const activeUnit = $derived(sectionUnit(active));
  const activeSubject = $derived(state?.narrative?.subjects.find((row) => row.subject_id === activeUnit.unit));
  const semesterName = $derived(semesters?.semesters.find((row) => row.id === semesters?.semesterId)?.name ?? "");
  const eyebrow = $derived(`${NARRATIVE_KIND_LABEL[kind]} ${NarrativeReaderText.REPORT} · ${period ? semesterName : monthLabel(month)}`);
  const view = (target: string, section?: string) => classNarrativeReaderRoute(target, { kind, month, ...(period ? { semester: semesters?.semesterId ?? "" } : {}), section });
  const open = (section: string) => void goto(view(classId, section), { replaceState: true });

  $effect(() => {
    if (session.user && !allowed) void goto(Route.CLASSES, { replaceState: true });
  });
  $effect(() => {
    const current = semesters;
    const wanted = asked;
    if (current) untrack(() => void current.load(wanted));
  });
  $effect(() => {
    const current = state;
    if (current && (period || schoolYear.loaded)) untrack(() => void current.load());
  });
  $effect(() => {
    if (!period) void schoolYear.load();
  });
  $effect(() => {
    if (period || !schoolYear.loaded || !month || requestedMonth === month) return;
    const params = new URLSearchParams(page.url.searchParams.toString());
    params.set("month", month);
    void goto(`${page.url.pathname}?${params.toString()}`, { replaceState: true });
  });
  $effect(() => {
    const current = reader;
    if (period || schoolYear.loaded) untrack(() => void current.load());
  });
</script>

{#snippet actions()}
  {#if reader.queue.total > 0}
    <PeriodStepper
      text={reader.queue.text}
      title={NarrativeReaderText.CLASS}
      previousLabel={reader.queue.previous ? `${NarrativeReaderText.PREVIOUS_CLASS}, ${reader.queue.previous.class.name}` : NarrativeReaderText.PREVIOUS_CLASS}
      nextLabel={reader.queue.next ? `${NarrativeReaderText.NEXT_CLASS}, ${reader.queue.next.class.name}` : NarrativeReaderText.NEXT_CLASS}
      canPrevious={reader.queue.previous !== null}
      canNext={reader.queue.next !== null}
      onprevious={() => reader.queue.previous && goto(view(reader.queue.previous.class.id))}
      onnext={() => reader.queue.next && goto(view(reader.queue.next.class.id))}
    />
  {/if}
  {#if state?.narrative?.can_decide}
    <Button label={NarrativeReaderText.REVISE} title={ClassNarrativeText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.working} onclick={() => state.openRevision()} />
    <Button label={NarrativeReaderText.APPROVE} title={state.decisionHint || undefined} disabled={state.working || state.decisionBlocked} loading={state.working} onclick={() => void state.approve()} />
  {/if}
{/snippet}

{#if allowed}
  <Page>
    <PageHeader title={reader.klass?.name ?? ""} {eyebrow} back={{ href: `${Route.CLASSES_REPORTS}?month=${month}`, text: NarrativeReaderText.BACK, label: NarrativeReaderText.BACK_LABEL }} {actions} />

    {#if period && semesters && semesters.status === LoadStatus.OK && semesters.semesters.length === 0}
      <EmptyState title={ClassNarrativeText.NO_SEMESTER} />
    {:else if period && semesters && semesters.status !== LoadStatus.OK && semesters.status !== LoadStatus.LOADING}
      <ErrorState title={ClassNarrativeText.FAILED} onretry={() => void semesters.load(asked)} />
    {:else if !state || state.status === LoadStatus.LOADING}
      <InlineLoader label={ClassNarrativeText.LOADING} />
    {:else if state.status !== LoadStatus.OK || !state.narrative}
      <ErrorState title={ClassNarrativeText.FAILED} onretry={() => void state.load()} />
    {:else if state.narrative.subjects.length === 0}
      <EmptyState title={ClassNarrativeText.NO_SUBJECTS} />
    {:else}
      <div class="reader">
        <aside class="rail"><NarrativeSectionList {sections} {active} onpick={open} plain defaultGroup={period ? ClassNarrativeText.SUBJECTS : ClassNarrativeText.OBJECTIVES} /></aside>
        <div class="body">
          {#if isSummaryKey(active) && state.narrative.summary}
            <NarrativeSummarySheet {state} summary={state.narrative.summary} level={levelOfSummaryKey(active)} />
          {:else if activeSubject && !period}
            <NarrativeObjectiveReader subject={activeSubject} students={state.students} {state} />
          {:else if activeSubject}
            {#key active}<NarrativeSubjectSheet {state} subject={activeSubject} level={activeUnit.level} period={semesterName} />{/key}
          {/if}
        </div>
        <aside class="review" aria-label={NarrativeReaderText.REVIEW}>
          <section aria-labelledby="reader-next">
            <h3 id="reader-next">{ClassNarrativeText.NEXT_TITLE}</h3>
            <StepList steps={narrativeSteps(state.narrative, state.reviews)} label={ClassNarrativeText.NEXT_CAPTION} />
          </section>
          <!-- The points asked for, so the editor answers an unclear one here too. -->
          <NarrativeRevisionList {state} />
          <section aria-labelledby="reader-trail">
            <h3 id="reader-trail">{ClassNarrativeText.TRAIL}</h3>
            <ReviewTrail steps={narrativeTrail(state.reviews, state.narrative?.review.phases ?? 1, state.narrative?.subjects ?? [], state.narrative?.events ?? [])} empty={ClassNarrativeText.TRAIL_NONE} fill />
          </section>
        </aside>
      </div>
    {/if}
  </Page>

  {#if state}
    <RevisionDialog
      id="reader-revision"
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
{/if}


<style lang="scss">
  .reader {
    display: grid;
    grid-template-columns: 13.5rem minmax(0, 1fr) 17.5rem;
    align-items: start;
    gap: var(--space-6);

    @include below-desktop {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .rail {
    position: sticky;
    top: var(--space-6);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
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

    @include side-fits-main;
  }

  h3 {
    margin: 0 0 var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
