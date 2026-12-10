<script lang="ts">
  import ReportLevelTrend from "#lib/components/class-report/ReportLevelTrend.svelte";
  import { schoolYear } from "#lib/stores/school-year.svelte.ts";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import ReportSubjectList from "#lib/components/class-report/ReportSubjectList.svelte";
  import ClassDeliverySection from "#lib/components/class-report/ClassDeliverySection.svelte";
  import PhotosTodoCard from "#lib/components/class-report/PhotosTodoCard.svelte";
  import ReportOverview from "#lib/components/class-report/ReportOverview.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, PhotosTodoText, ReportProgressText, ReportReviewText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportRoute } from "#lib/constants/routes.ts";
  import { ClassReportProgressState } from "#lib/stores/class-report-progress.svelte.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import ClassReportReviewBar from "#lib/components/class-report/ClassReportReviewBar.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { monthRailRows, readMonth } from "#lib/utils/class-report.ts";
  import { monthlyPhotosTodo } from "#lib/utils/photos-todo.ts";

  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  // The review of the month: its bar is at the top. Send to Coordinator is not here: it is in the row of tabs on the page of a student, where the report is opened.
  const review = new ClassReportReviewState();
  const report = $derived(new ClassReportState(classId, month));
  const months = $derived(new ClassReportProgressState(classId));
  const photos = $derived(report.overview ? monthlyPhotosTodo(report.overview) : []);

  $effect(() => {
    const current = report;
    // What the report says changes when it is sent or sent back.
    void review.changes;
    untrack(() => void current.load());
  });
  $effect(() => {
    void review.point(classId, month);
  });
  // Where each month stands, reloaded when this report is sent or sent back.
  $effect(() => {
    const current = months;
    void review.changes;
    untrack(() => void current.load());
  });
  $effect(() => {
    void schoolYear.load();
  });
</script>

{#snippet side()}
  <IepMonthPanel rows={monthRailRows(month, months.stands, undefined, schoolYear.months)} selected={month} onselect={(next) => goto(classMonthlyReportRoute(classId, next), { replaceState: true })} />
{/snippet}

{#if report.status === LoadStatus.OK && report.overview && report.report}
  <ReportShell {side}>
    <ClassReportReviewBar {review} />
    <IepDocSection plain id="report-overview" number={1} title={ClassReportText.OVERVIEW_TITLE}>
      <ReportOverview {classId} overview={report.overview} />
    </IepDocSection>
    <IepDocSection plain id="report-subjects" number={2} title={ClassReportText.SUBJECTS}>
      {#if report.report.subjects.length === 0}
        <p class="muted">{ClassReportText.NO_SUBJECTS}</p>
      {:else}
        <ReportSubjectList {classId} sections={report.report.subjects} overview={report.overview} />
      {/if}
    </IepDocSection>
    {#if photos.length > 0}
      <IepDocSection plain id="report-photos-todo" number={3} title={PhotosTodoText.TITLE}>
        <PhotosTodoCard rows={photos} idPrefix="photos-todo" />
      </IepDocSection>
    {/if}
    {#if review.report}
      <IepDocSection plain id="report-delivery-section" number={photos.length > 0 ? 4 : 3} title={ReportReviewText.DELIVERY}>
        <ClassDeliverySection {review} id="report-delivery" />
      </IepDocSection>
    {/if}
    <IepDocSection plain id="report-trend" number={(photos.length > 0 ? 4 : 3) + (review.report ? 1 : 0)} title={ReportProgressText.TREND}>
      <ReportLevelTrend {classId} />
    </IepDocSection>
  </ReportShell>
{:else if report.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => report.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}

<ReportRevisionDialog {review} />

<style lang="scss">
  .muted {
    color: var(--color-text-muted);
  }
</style>
