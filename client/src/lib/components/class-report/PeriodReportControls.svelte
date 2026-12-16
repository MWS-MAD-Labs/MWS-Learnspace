<script lang="ts">
  import { ClassNarrativeText } from "#lib/constants/class-narrative.ts";
  import { Badge, Button, PeriodStepper, SegmentedControl } from "#lib/components/ui/index.ts";
  import { ReportView } from "#lib/constants/class-report.ts";
  import { REPORT_VIEW_OPTIONS } from "#lib/utils/report-view.ts";
  import { MonthlyPageText, ReportReviewText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ButtonVariant } from "#lib/constants/ui.ts";
  import type { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { statusTone } from "#lib/utils/class-report.ts";

  let { kind, semesterName, canPrevious, canNext, onsemester, review, guardianHref, sendNow = null, onreturn = null, returning = false, view = null, onview = () => undefined, standing = null }: { kind: string; semesterName: string; canPrevious: boolean; canNext: boolean; onsemester: (step: -1 | 1) => void; review: ClassReportReviewState; guardianHref: string | null; sendNow?: { run: () => void; loading: boolean; disabled: boolean; title?: string } | null; onreturn?: (() => void) | null; returning?: boolean; view?: ReportView | null; onview?: (view: ReportView) => void; standing?: { label: string; waiting: string | null } | null } = $props();
  const send = $derived(review.sendAction[0]);
</script>

<div class="controls">
  <div class="where">
    <PeriodStepper text={semesterName} title={kind} previousLabel="Previous Semester" nextLabel="Next Semester" {canPrevious} {canNext} onprevious={() => onsemester(-1)} onnext={() => onsemester(1)} />
    {#if view}<SegmentedControl id="report-view" legend={MonthlyPageText.VIEW} options={REPORT_VIEW_OPTIONS} value={view} onchange={(value) => onview(value as ReportView)} />{/if}
    {#if view === ReportView.NARRATIVE && standing}
      <Badge label={standing.label} />
      {#if standing.waiting}<span class="muted">{standing.waiting}</span>{/if}
    {:else if review.report}<Badge label={STATUS_LABEL[review.report.status]} tone={statusTone(review.report.status)} />{/if}
  </div>
  <div class="actions">
    {#if sendNow}<Button label={ReportReviewText.SEND_NOW} title={sendNow.title ?? ReportReviewText.SEND_NOW} disabled={sendNow.disabled} loading={sendNow.loading} onclick={sendNow.run} />{/if}
    {#if guardianHref}<a class="link-button" href={guardianHref}>{MonthlyPageText.GUARDIAN_VIEW}</a>{/if}
    {#if review.report?.can_review}
      <Button label={MonthlyPageText.REVISE} title={ReportReviewText.REQUEST_REVISION} variant={ButtonVariant.OUTLINE} disabled={review.saving} onclick={() => review.openRevision()} />
      <Button label={MonthlyPageText.APPROVE} title={ReportReviewText.APPROVE} loading={review.saving} onclick={() => review.approve()} />
    {:else if onreturn}
      <Button label={ClassNarrativeText.BACK_TO_DRAFT} title={ClassNarrativeText.BACK_TO_DRAFT_TITLE} variant={ButtonVariant.OUTLINE} disabled={returning} onclick={onreturn} />
    {/if}
    {#if send}<Button label={MonthlyPageText.SEND} title={send.title ?? ReportReviewText.SEND} disabled={send.disabled} loading={send.loading} onclick={send.run} />{/if}
  </div>
</div>

<style lang="scss">
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
  .where, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); }
  .actions { gap: var(--space-2); }
  .link-button { @include button-base; @include button-outline; display: inline-flex; padding: 0 var(--space-4); text-decoration: none; }
</style>
