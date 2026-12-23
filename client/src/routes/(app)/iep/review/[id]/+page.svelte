<script lang="ts">
  import { ChevronLeft } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepGoalCard from "#lib/components/iep/IepGoalCard.svelte";
  import IepHistoryDialog from "#lib/components/iep/IepHistoryDialog.svelte";
  import IepLearningContext from "#lib/components/iep/IepLearningContext.svelte";
  import IepNoteDialog from "#lib/components/iep/IepNoteDialog.svelte";
  import IepNoteList from "#lib/components/iep/IepNoteList.svelte";
  import IepReopenDialog from "#lib/components/iep/IepReopenDialog.svelte";
  import { Badge, Button, Card, EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepNoteText, IepReviewText, IepText } from "#lib/constants/copy.ts";
  import { IepPlanStatus, IepReadiness } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { IEP_STUDENTS_TAB, Route } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
  import { IepReviewState } from "#lib/stores/iep-review.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { PLAN_STATUS_LABEL, PLAN_STATUS_TONE, notesOf, planPeriodLabel, planName, readyBlock, reviewHref, weekOfSearch } from "#lib/utils/iep.ts";

  // The review of a plan that waits to be marked ready: a page of its own, apart from the tabs of the IEP of the student, with what the
  // coordinator does about the plan: mark it ready, leave a note, take it back to a draft, and go on to the next.
  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_MANAGE) ?? false);
  const student = new IepDesignState(studentId, schoolToday, weekOfSearch(page.url.searchParams));
  const review = new IepReviewState(student);
  const design = $derived(student.design);
  const status = $derived(design?.plan_status ?? IepPlanStatus.NOT_STARTED);
  const blocked = $derived(design ? readyBlock(design) : null);

  // Someone who does not mark plans has no review to make: this address goes home.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    if (!allowed) return;
    void student.load();
    void review.load();
  });

  async function mark() {
    const next = await review.markReady();
    if (next === false) return;
    await goto(next ? reviewHref(next) : IEP_STUDENTS_TAB);
  }
</script>

{#if allowed}
  <section class="page">
    <header class="bar">
      <div class="title">
        <h1>{IepReviewText.TITLE}{#if design}: {design.student.full_name}{/if}</h1>
        {#if design?.plan}
          <p class="meta">
            <Badge label={PLAN_STATUS_LABEL[status]} tone={PLAN_STATUS_TONE[status]} />
            {#if design.student.class}<span class="item">{design.student.class.name}</span>{/if}
            <span class="item">{planName(design.plan)}</span>
            <span class="item">{planPeriodLabel(design.plan)}</span>
            {#if review.position > 0}<span class="item">{review.position} {IepReviewText.OF} {review.total} {IepReviewText.WAITING}</span>{/if}
          </p>
        {/if}
      </div>
      <div class="end">
        {#if design}
          <div class="actions">
            {#if status === IepPlanStatus.READY}
              <Button label={IepText.BACK_TO_DRAFT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} loading={student.saving} onclick={() => student.setReadiness(IepReadiness.DRAFT)} />
            {:else if status === IepPlanStatus.DRAFT}
              <Button label={IepText.MARK_READY} size={ButtonSize.COMPACT} loading={review.marking} disabled={!review.canMark} onclick={mark} />
            {/if}
            {#if design.version > 0}
              <Button label={IepReviewText.ADD_NOTE} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} onclick={() => student.openNote(null)} />
            {/if}
          </div>
        {/if}
        <a class="back" href={IEP_STUDENTS_TAB}><ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />{IepReviewText.BACK_TO_LIST}</a>
      </div>
    </header>

    {#if student.status === LoadStatus.LOADING}
      <InlineLoader label={IepText.LOADING} />
    {:else if student.status !== LoadStatus.OK || !design}
      <ErrorState title={IepText.FAILED_TITLE} onretry={() => student.load()} />
    {:else}
      {#if status === IepPlanStatus.DRAFT && blocked}<p class="hint">{blocked}</p>{/if}
      {#if status !== IepPlanStatus.DRAFT && review.position === 0}<p class="hint">{IepReviewText.NOT_WAITING}</p>{/if}
      <nav class="steps" aria-label={IepReviewText.LABEL}>
        <Button label={IepReviewText.PREVIOUS} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={!review.previous} onclick={() => review.previous && goto(reviewHref(review.previous))} />
        <Button label={IepReviewText.NEXT} variant={ButtonVariant.OUTLINE} size={ButtonSize.COMPACT} disabled={!review.next} onclick={() => review.next && goto(reviewHref(review.next))} />
      </nav>
      {#if notesOf(design.notes, null).length > 0}
        <section class="plan-notes" aria-labelledby="review-notes-title">
          <h2 id="review-notes-title">{IepNoteText.PLAN_NOTES}</h2>
          <IepNoteList notes={notesOf(design.notes, null)} state={student} canWrite={false} canManage={design.can_manage} />
        </section>
      {/if}
      <Card>
        <IepLearningContext student={design.student} hasSupportTeacher={design.supports.length > 0} />
      </Card>
      {#if design.goals.length === 0}
        <EmptyState title={IepText.NO_PLAN} />
      {:else}
        <Card>
          <div class="goals">
            {#each design.goals as goal (goal.id)}
              <IepGoalCard {goal} state={student} canWrite={false} canManage={design.can_manage} notes={notesOf(design.notes, goal.id)} />
            {/each}
          </div>
        </Card>
      {/if}
      <IepNoteDialog state={student} title={student.noting?.goalId ? IepNoteText.TITLE_GOAL : IepNoteText.TITLE} />
      <IepReopenDialog state={student} />
      <IepHistoryDialog state={student} />
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-4);
  }

  .title {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .end {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4);
  }

  // As the Back of every page header: at the right of the title row, quiet.
  .back {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    text-decoration: none;
    @include transition(color);

    &:hover {
      color: var(--color-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .meta,
  .hint {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  // A dot between the parts of the line, not a comma.
  .item + .item::before {
    content: "";
    display: inline-block;
    width: 3px;
    height: 3px;
    margin-inline-end: var(--space-3);
    vertical-align: middle;
    background: var(--color-border-strong);
  }

  .actions,
  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .plan-notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .goals {
    display: flex;
    flex-direction: column;
    gap: var(--space-5, var(--space-4));
  }

  .goals > :global(.goal + .goal) {
    padding-top: var(--space-5, var(--space-4));
    border-top: 1px solid var(--color-border-subtle);
  }
</style>
