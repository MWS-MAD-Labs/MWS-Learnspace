<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSummaryCard from "#lib/components/class-narrative/NarrativeSummaryCard.svelte";
  import NarrativeSubjectCard from "#lib/components/class-narrative/NarrativeSubjectCard.svelte";
  import NarrativeEdits from "#lib/components/class-narrative/NarrativeEdits.svelte";
  import NarrativeWords from "#lib/components/class-narrative/NarrativeWords.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import DeliveryTrack from "#lib/components/review/DeliveryTrack.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { Badge, Button, Card, EmptyState, ErrorState, InlineLoader, SegmentedControl, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, NARRATIVE_KIND_LABEL, NARRATIVE_STATUS_LABEL, NarrativeKind, NarrativeStatus, isPeriodKind } from "#lib/constants/class-narrative.ts";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { classNarrativeRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { monthLabel, readMonth } from "#lib/utils/class-report.ts";
  import { narrativeMonths, narrativeTrack, narrativeTrail, readKind, waitingFor, withStatus } from "#lib/utils/class-narrative.ts";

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

<section class="page">
  <div class="bar">
    <SegmentedControl id="narrative-kind" legend={ClassNarrativeText.KIND} options={kinds} value={kind} onchange={(value) => void goto(classNarrativeRoute(classId, { kind: value }), { replaceState: true })} />
    {#if period}
      <Select id="narrative-semester" label={ClassNarrativeText.SEMESTER} hideLabel options={semesterOptions} value={semesters?.semesterId ?? ""} onchange={(value) => void goto(classNarrativeRoute(classId, { kind, semester: value }), { replaceState: true })} />
    {:else}
      <Select id="narrative-month" label={ClassNarrativeText.MONTH} hideLabel options={months} value={month} onchange={(value) => void goto(classNarrativeRoute(classId, { month: value }), { replaceState: true })} />
    {/if}
    {#if state?.narrative}
      <Badge label={state.narrative.status ? NARRATIVE_STATUS_LABEL[state.narrative.status] : NARRATIVE_STATUS_LABEL.DRAFT} />
      {#if state.narrative.status === null || state.narrative.status === NarrativeStatus.DRAFT || state.narrative.status === NarrativeStatus.REVISION_REQUESTED}<span class="muted">{state.progress.done}/{state.progress.total} {ClassNarrativeText.PROGRESS}</span>{/if}
      {#if waitingFor(state.narrative.review)}<span class="muted">{waitingFor(state.narrative.review)}</span>{/if}
      {#if state.narrative.can_decide}
        <Button label={ClassNarrativeText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.working} onclick={() => state.openRevision()} />
        <Button label={ClassNarrativeText.APPROVE} disabled={state.working} loading={state.working} onclick={() => void state.approve()} />
      {/if}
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
    <NarrativeWords />
    {#if state.narrative.summary}<NarrativeSummaryCard {state} summary={state.narrative.summary} />{/if}
    {#each state.narrative.subjects as subject (subject.subject_id)}
      <NarrativeSubjectCard {state} {subject} />
    {/each}
    {#if loaded && state && edits}<NarrativeEdits {state} {edits} />{/if}
    <Card>
      <section aria-labelledby="narrative-next">
        <h2 id="narrative-next">{ClassNarrativeText.NEXT_TITLE}</h2>
        <DeliveryTrack steps={narrativeTrack(state.narrative, state.reviews)} caption={ClassNarrativeText.NEXT_CAPTION} resendLabel="" />
      </section>
    </Card>
    <Card>
      <section aria-labelledby="narrative-trail">
        <h2 id="narrative-trail">{ClassNarrativeText.TRAIL}</h2>
        <ReviewTrail steps={narrativeTrail(state.reviews)} empty={ClassNarrativeText.TRAIL_NONE} />
      </section>
    </Card>
  {/if}
</section>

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
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
  }

  h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--text-md);
    font-weight: 600;
  }
</style>
