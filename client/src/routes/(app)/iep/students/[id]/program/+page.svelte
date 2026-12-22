<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { page } from "$app/state";
  import IepReportPanel from "#lib/components/iep/IepReportPanel.svelte";
  import IepWeekReviewBar from "#lib/components/iep/IepWeekReviewBar.svelte";
  import { Card, ErrorState, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepProgramText, IepTimelineText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { iepProgramViewRoute } from "#lib/constants/routes.ts";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";

  // The semester report of the student: its status and the way to look at it at the top, its words, delivery and trail below. The plan of the
  // semester is written in the Plan IEP tab; View still opens its sheet beside the progress report.
  const studentId = page.params.id ?? "";
  const reports = new IepSemesterReportsState(studentId);
  const semesterItem = $derived(reports.items.find((item) => item.report_type === IepReportType.SEMESTER) ?? null);
  const reportState = $derived(semesterItem ? new IepReportState(semesterItem.id) : null);
  $effect(() => {
    const current = reportState;
    if (current) untrack(() => void current.load());
  });
  onMount(() => void reports.load());
</script>

<section class="page">
  {#if reports.status === LoadStatus.LOADING}
    <InlineLoader label={IepProgramText.LOADING} />
  {:else if reports.status !== LoadStatus.OK}
    <ErrorState title={IepProgramText.FAILED} onretry={() => reports.load()} />
  {:else}
    <header class="bar">
      <h1>{IepProgramText.SEMESTER_REPORT}</h1>
      <IepWeekReviewBar state={reportState} {studentId} sheet={{ href: iepProgramViewRoute(studentId) }} />
    </header>
    <Card>
      <section class="report" id={semesterItem ? `report-${semesterItem.id}` : "semester-report"} aria-label={IepProgramText.SEMESTER_REPORT}>
        <IepReportPanel {studentId} state={reportState} withNarrative empty={IepTimelineText.NO_SEMESTER_REPORTS} />
      </section>
    </Card>
  {/if}
</section>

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

  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    scroll-margin-top: var(--space-4);
  }
</style>
