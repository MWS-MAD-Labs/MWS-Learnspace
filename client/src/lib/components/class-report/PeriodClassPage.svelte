<script lang="ts">
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ClassReportReviewBar from "#lib/components/class-report/ClassReportReviewBar.svelte";
  import IepDocSection from "#lib/components/iep/IepDocSection.svelte";
  import IepMonthPanel from "#lib/components/iep/IepMonthPanel.svelte";
  import ClassDeliverySection from "#lib/components/class-report/ClassDeliverySection.svelte";
  import PhotosTodoCard from "#lib/components/class-report/PhotosTodoCard.svelte";
  import MidActivityList from "#lib/components/class-report/MidActivityList.svelte";
  import MidOverview from "#lib/components/class-report/MidOverview.svelte";
  import ReportRevisionDialog from "#lib/components/class-report/ReportRevisionDialog.svelte";
  import ReportShell from "#lib/components/class-report/ReportShell.svelte";
  import { EmptyState, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { MidReportText, PhotosTodoText, ReportReviewText } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMidReportRoute, classMidReportStudentRoute } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ClassReportReviewState } from "#lib/stores/class-report-review.svelte.ts";
  import { periodReviewDriver } from "#lib/stores/mid-report-driver.ts";
  import { MidReportState } from "#lib/stores/mid-report.svelte.ts";
  import { midActivityItems, midRailRows, midStudentsDone, recallStand } from "#lib/utils/mid-report.ts";
  import { periodPhotosTodo } from "#lib/utils/photos-todo.ts";

  // Which of the two reports of a semester the page is of.
  let { kind }: { kind: PeriodKind } = $props();

  const classId = $derived(page.params.id ?? "");
  const asked = $derived(page.url.searchParams.get("semester"));
  const report = $derived(new MidReportState(classId, schoolToday(), kind));
  // The review of the semester: its bar is at the top. Send to Coordinator is on the page of a student, where the report is opened.
  // svelte-ignore state_referenced_locally
  const review = new ClassReportReviewState(periodReviewDriver(kind));

  const photos = $derived(report.overview && report.report ? periodPhotosTodo(report.overview, new Set(midActivityItems(report.report.pillars).filter((activity) => activity.can_write).map((activity) => activity.subject.id))) : []);

  $effect(() => {
    const current = report;
    const wanted = asked;
    void review.changes;
    untrack(() => void current.load(wanted));
  });
  $effect(() => {
    if (report.semesterId) void review.point(classId, report.semesterId);
  });
</script>

{#snippet side()}
  <IepMonthPanel title={MidReportText.SEMESTERS} split={false} rows={midRailRows(report.semesters, report.semesterId, report.report?.status ?? null, report.overview ? midStudentsDone(report.overview) : undefined, kind, (id) => recallStand(classId, kind, id))} selected={report.semesterId} onselect={(next) => goto(classMidReportRoute(classId, next, kind), { replaceState: true })} />
{/snippet}

{#if report.status === LoadStatus.OK && report.semesters.length === 0}
  <EmptyState title={kind === PeriodKind.SEMESTER ? MidReportText.NO_SEMESTER_FULL : MidReportText.NO_SEMESTER} />
{:else if report.status === LoadStatus.OK && report.report && report.overview}
  <ReportShell {side}>
    <ClassReportReviewBar {review} studentRoute={(id, student, semester) => classMidReportStudentRoute(id, student, semester, kind)} />
    <IepDocSection plain id="mid-overview" number={1} title={MidReportText.STUDENTS}>
      <MidOverview {kind} {classId} semesterId={report.semesterId} overview={report.overview} />
    </IepDocSection>
    <IepDocSection plain id="mid-activities" number={2} title={MidReportText.ACTIVITIES}>
      {#if report.report.pillars.length === 0}
        <p class="muted">{MidReportText.NO_ACTIVITIES}</p>
      {:else}
        <MidActivityList {kind} {classId} semesterId={report.semesterId} pillars={report.report.pillars} overview={report.overview} />
      {/if}
    </IepDocSection>
    {#if photos.length > 0}
      <IepDocSection plain id="mid-photos-todo" number={3} title={PhotosTodoText.TITLE}>
        <PhotosTodoCard rows={photos} idPrefix="photos-todo" />
      </IepDocSection>
    {/if}
    {#if review.report}
      <IepDocSection plain id="period-delivery-section" number={photos.length > 0 ? 4 : 3} title={ReportReviewText.DELIVERY}>
        <ClassDeliverySection {review} id="period-delivery" />
      </IepDocSection>
    {/if}
  </ReportShell>
{:else if report.status === LoadStatus.FORBIDDEN || report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={MidReportText.FAILED} onretry={() => report.load(asked)} />
{:else}
  <InlineLoader label={MidReportText.LOADING} />
{/if}

<ReportRevisionDialog {review} />

<style lang="scss">
  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
