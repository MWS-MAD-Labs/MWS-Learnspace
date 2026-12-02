<script lang="ts">
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import NarrativeSubjectCard from "#lib/components/class-narrative/NarrativeSubjectCard.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import { Badge, Button, EmptyState, ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassNarrativeText, NARRATIVE_STATUS_LABEL } from "#lib/constants/class-narrative.ts";
  import { classNarrativeRoute } from "#lib/constants/routes.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { monthLabel, readMonth } from "#lib/utils/class-report.ts";
  import { narrativeMonths, narrativeTrail } from "#lib/utils/class-narrative.ts";

  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const state = $derived(new ClassNarrativeState(classId, month));
  const months = $derived(narrativeMonths(month).map((value) => ({ value, label: monthLabel(value) })));

  $effect(() => {
    const current = state;
    untrack(() => void current.load());
  });
</script>

<section class="page">
  <div class="bar">
    <Select id="narrative-month" label={ClassNarrativeText.MONTH} hideLabel options={months} value={month} onchange={(value) => void goto(classNarrativeRoute(classId, value), { replaceState: true })} />
    {#if state.narrative}
      <Badge label={state.narrative.status ? NARRATIVE_STATUS_LABEL[state.narrative.status] : NARRATIVE_STATUS_LABEL.DRAFT} />
      {#if state.narrative.can_submit}<Button label={ClassNarrativeText.SUBMIT} disabled={state.dirty || state.working} loading={state.working} onclick={() => void state.submit()} />{/if}
      {#if state.narrative.can_decide}
        <Button label={ClassNarrativeText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={state.working} onclick={() => state.openRevision()} />
        <Button label={ClassNarrativeText.APPROVE} disabled={state.working} loading={state.working} onclick={() => void state.approve()} />
      {/if}
    {/if}
  </div>

  {#if state.status === LoadStatus.LOADING}
    <InlineLoader label={ClassNarrativeText.LOADING} />
  {:else if state.status !== LoadStatus.OK || !state.narrative}
    <ErrorState title={ClassNarrativeText.FAILED} onretry={() => void state.load()} />
  {:else if state.narrative.subjects.length === 0}
    <EmptyState title={ClassNarrativeText.NO_SUBJECTS} />
  {:else}
    {#each state.narrative.subjects as subject (subject.subject_id)}
      <NarrativeSubjectCard {state} {subject} />
    {/each}
    <section aria-labelledby="narrative-trail">
      <h2 id="narrative-trail">{ClassNarrativeText.TRAIL}</h2>
      <ReviewTrail steps={narrativeTrail(state.reviews)} empty={ClassNarrativeText.TRAIL_NONE} />
    </section>
  {/if}
</section>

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

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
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
