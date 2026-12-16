<script lang="ts">
  import { untrack } from "svelte";
  import NarrativeRevisionList from "./NarrativeRevisionList.svelte";
  import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
  import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
  import { Button, ListPopover, StepList, TabList } from "#lib/components/ui/index.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassNarrativeText, isPeriodKind, NarrativeReaderText, NarrativeStatus, ReviewPanelTab } from "#lib/constants/class-narrative.ts";
  import { ReportReviewText } from "#lib/constants/class-report.ts";
  import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { classDeliveryAfter } from "#lib/utils/class-report-review.ts";
  import { narrativeSteps, narrativeTrail, narrativeWaiting, reviewPanelStart, reviewPanelTabs, tokenGapGroups } from "#lib/utils/class-narrative.ts";

  // The one review panel of a narrative, the same for who writes and who reviews: how many required sections are done above, then a tab each for what
  // happens next, the revisions asked, and the trail. `beside`: the panel stands next to the sheet, as tall as it, and scrolls.
  // A monthly narrative goes on to the guardians in the same list: the email notice, with Resend, and who read it, from the report of the month.
  // `review`: the report the page already holds, else the panel loads its own.
  let { state: narrative, beside = false, review }: { state: ClassNarrativeState; beside?: boolean; review?: ClassReportReviewState } = $props();
  const monthly = $derived(!isPeriodKind(narrative.kind));
  const own = $derived(review || !monthly ? null : new ClassReportReviewState());
  const report = $derived(review ?? own);
  $effect(() => {
    const current = own;
    const key = [narrative.classId, narrative.month] as const;
    void narrative.narrative?.status;
    if (current) untrack(() => void (current.classId === key[0] && current.month === key[1] ? current.load() : current.point(key[0], key[1])));
  });
  const after = $derived(monthly && report?.report ? classDeliveryAfter(report.report, report.report.can_resend ? { label: ReportReviewText.RESEND, run: () => void report.resend(), loading: report.saving } : undefined) : []);
  const steps = $derived(narrative.narrative ? [...narrativeSteps(narrative.narrative, narrative.reviews, true), ...after] : []);

  const waiting = $derived(narrativeWaiting(narrative.progress.pending ?? []));
  const gaps = $derived(tokenGapGroups(narrative.tokenGaps));
  const writable = $derived(narrative.narrative?.status === null || narrative.narrative?.status === NarrativeStatus.DRAFT || narrative.narrative?.status === NarrativeStatus.REVISION_REQUESTED);
  const tabs = $derived(reviewPanelTabs(narrative.reviews, narrative.narrative?.subjects ?? [], narrative.revisionsNeedYou));
  // A tab picked holds for the narrative it was picked on; another month or report opens on its own start.
  let picked = $state<{ for: ClassNarrativeState; tab: ReviewPanelTab } | null>(null);
  const tab = $derived(picked && picked.for === narrative && tabs.some((row) => row.value === picked!.tab) ? picked.tab : reviewPanelStart(narrative.narrative?.status, tabs, narrative.narrative?.can_decide ? narrative.unclearLeft : 0, narrative.revisionsForYou));
</script>

{#if narrative.narrative}
  <aside class="review" class:beside aria-label={NarrativeReaderText.REVIEW}>
    <p class="progress">{narrative.progress.done} of {narrative.progress.total} {ClassNarrativeText.REQUIRED_PROGRESS}</p>
    {#if tabs.length > 1}
      <TabList id="narrative-review-tabs" label={ClassNarrativeText.REVIEW_TABS} {tabs} value={tab} onchange={(value) => (picked = { for: narrative, tab: value })} />
    {/if}
    <div class="body" role={tabs.length > 1 ? "tabpanel" : undefined} aria-labelledby={tabs.length > 1 ? `narrative-review-tabs-${tab}` : undefined}>
      {#if tab === ReviewPanelTab.NEXT}
        {#if gaps.length > 0}
          <div class="status">
            <div class="waiting">
              <span>{ClassNarrativeText.MISSING_DETAILS_LEAD}</span>
              <ListPopover id="narrative-review-gaps" label="{narrative.tokenGaps.length} {ClassNarrativeText.MISSING_DETAILS}" dialogLabel={ClassNarrativeText.MISSING_DETAILS} groups={gaps} />
            </div>
          </div>
        {/if}
        {#if waiting || writable}
          <div class="status">
            {#if waiting}
              <div class="waiting">
                {#if waiting.direct}
                  <span>{waiting.direct}</span>
                {:else}
                  <span>{ClassNarrativeText.WAITING_FOR_SECTION}</span>
                  <ListPopover id="narrative-review-waiting" label="{waiting.count} {ClassNarrativeText.SECTIONS_WAITING}" dialogLabel={ClassNarrativeText.WAITING_SECTIONS} groups={[{ items: waiting.items }]} />
                {/if}
              </div>
            {/if}
            {#if writable}<p class="note">{ClassNarrativeText.AUTO_SEND}</p>{/if}
          </div>
        {/if}
        <section aria-labelledby="narrative-next">
          <h3 id="narrative-next">{ClassNarrativeText.NEXT_TITLE}</h3>
          <StepList {steps} label={ClassNarrativeText.NEXT_CAPTION} />
        </section>
        {#if narrative.narrative.can_return}
          <div class="return"><Button label={ClassNarrativeText.BACK_TO_DRAFT} variant={ButtonVariant.OUTLINE} disabled={narrative.working} onclick={() => narrative.openReturn()} /></div>
        {/if}
      {:else if tab === ReviewPanelTab.REVISIONS}
        <NarrativeRevisionList state={narrative} bare />
      {:else}
        <section aria-labelledby="narrative-trail">
          <h3 id="narrative-trail">{ClassNarrativeText.TRAIL}</h3>
          <ReviewTrail steps={narrativeTrail(narrative.reviews, narrative.narrative.review.phases.length, narrative.narrative.subjects, narrative.narrative.events)} empty={ClassNarrativeText.TRAIL_NONE} fill={beside} />
        </section>
      {/if}
    </div>
  </aside>
  <RevisionDialog
    id="narrative-return"
    title={ClassNarrativeText.BACK_TO_DRAFT}
    message={ClassNarrativeText.RETURN_MESSAGE}
    commentLabel={ClassNarrativeText.RETURN_REASON}
    closeLabel={ClassNarrativeText.CLOSE}
    confirmLabel={ClassNarrativeText.BACK_TO_DRAFT}
    open={narrative.returning}
    comment={narrative.returnReason}
    maxLength={LIMITS.NARRATIVE_RETURN_REASON_MAX}
    saving={narrative.working}
    canSubmit={narrative.canSubmitReturn}
    oncomment={(value) => (narrative.returnReason = value)}
    onsubmit={() => void narrative.returnToDraft()}
    onclose={() => narrative.closeReturn()}
  />
{/if}

<style lang="scss">
  .return { display: flex; justify-content: flex-end; }
  .review {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    padding: var(--space-5);
    border: 1px solid var(--color-border-subtle);
    border-radius: var(--radius-md);
    background: var(--color-surface-card);

    &.beside {
      @include side-fits-main;
    }
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .status {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .progress {
    margin: 0;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .waiting {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    line-height: 1.5;
  }

  h3 {
    margin: 0 0 var(--space-3);
    font-family: var(--font-body);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
