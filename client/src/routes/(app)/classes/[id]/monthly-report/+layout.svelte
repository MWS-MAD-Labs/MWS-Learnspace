<script lang="ts">
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { Badge, Button, Tabs } from "#lib/components/ui/index.ts";
  import { ReportReviewText, ReportSubTabLabel, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { classMonthlyReportMonthlyRoute, classMonthlyReportRoute } from "#lib/constants/routes.ts";
  import { ButtonSize, ButtonVariant } from "#lib/constants/ui.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { provideReportReview } from "#lib/stores/class-report-review-context.ts";
  import { notReadyText, readMonth, statusTone } from "#lib/utils/class-report.ts";

  let { children }: { children: Snippet } = $props();

  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const overview = $derived(classMonthlyReportRoute(classId));
  const monthly = $derived(classMonthlyReportMonthlyRoute(classId));
  const tabs = $derived([
    { label: ReportSubTabLabel.OVERVIEW, href: overview },
    { label: ReportSubTabLabel.MONTHLY, href: monthly },
  ]);
  // The overview is the only page at its own address; the month and the document of a student are the Monthly tab.
  const current = $derived(page.url.pathname === overview ? overview : monthly);

  // The review of the month looked at: the pages below read the same state, and load again when it changes what the report says.
  const review = new ClassReportReviewState();
  provideReportReview(review);
  $effect(() => {
    void review.point(classId, month);
  });
  const report = $derived(review.report);
  // The one who sends it sees Send even while it cannot be sent, with why; the reviewers see their two buttons at their stage.
  const sendOff = $derived(report !== null && report.can_send && !report.can_submit);
</script>

<div class="sub">
  <div class="tabrow">
    <Tabs label={ReportSubTabLabel.NAVIGATION} {tabs} {current} />
    {#if report}
      <div class="bar">
        <Badge label={STATUS_LABEL[report.status]} tone={statusTone(report.status)} />
        {#if report.can_send}
          <Button label={ReportReviewText.SEND} size={ButtonSize.COMPACT} disabled={sendOff || review.saving} loading={review.saving} onclick={() => review.submit()} />
          {#if sendOff && report.not_ready_students > 0}<span class="why">{notReadyText(report.not_ready_students)}</span>{/if}
        {/if}
        {#if report.can_review}
          <Button label={ReportReviewText.REQUEST_REVISION} size={ButtonSize.COMPACT} variant={ButtonVariant.OUTLINE} onclick={() => review.openRevision()} />
          <Button label={ReportReviewText.APPROVE} size={ButtonSize.COMPACT} loading={review.saving} onclick={() => review.approve()} />
        {/if}
      </div>
    {/if}
  </div>
  {@render children()}
</div>
<ReportRevisionDialog {review} />

<style lang="scss">
  // The tabs and, at the right, where the report stands and what the person may do with it.
  .tabrow {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--space-3);
    border-bottom: 1px solid var(--color-border-subtle);

    :global(.tabs) {
      border-bottom: none;
    }
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
    margin-inline-start: auto;
  }

  .why {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .sub {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }
</style>
