<script lang="ts">
  import { ChevronLeft, ChevronRight } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import ReportOverview from "#lib/components/class-report/ReportOverview.svelte";
  import ReportStudentDialog from "#lib/components/class-report/ReportStudentDialog.svelte";
  import ReportSubjectDialog from "#lib/components/class-report/ReportSubjectDialog.svelte";
  import { Badge, EmptyState, ErrorState, IconButton, InlineLoader } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { ClassReportText, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMonthlyReportRoute } from "#lib/constants/routes.ts";
  import { ClassReportState } from "#lib/stores/class-report.svelte.ts";
  import { monthLabel, readMonth, shiftMonth, statusTone } from "#lib/utils/class-report.ts";

  const classId = $derived(page.params.id ?? "");
  const month = $derived(readMonth(page.url.searchParams.get("month")));
  const report = $derived(new ClassReportState(classId, month));
  const section = $derived(report.editing?.kind === "subject" ? report.report?.subjects.find((row) => row.subject.id === (report.editing as { subjectId: string }).subjectId) : undefined);

  $effect(() => {
    const current = report;
    untrack(() => void current.load());
  });

  const go = (target: string) => goto(classMonthlyReportRoute(classId, target));
</script>

<div class="bar">
  <IconButton label={ClassReportText.PREVIOUS_MONTH} icon={ChevronLeft} onclick={() => go(shiftMonth(month, -1))} />
  <h2>{monthLabel(month)}</h2>
  <IconButton label={ClassReportText.NEXT_MONTH} icon={ChevronRight} onclick={() => go(shiftMonth(month, 1))} />
  {#if report.report}<Badge label={STATUS_LABEL[report.report.status]} tone={statusTone(report.report.status)} />{/if}
</div>

{#if report.status === LoadStatus.OK && report.overview}
  <ReportOverview state={report} overview={report.overview} />
  {#if section && report.report}
    <ReportSubjectDialog {classId} {month} {section} onsaved={(data) => { report.applyReport(data); void report.refreshOverview(); }} onclose={() => report.close()} />
  {:else if report.editing?.kind === "student"}
    <ReportStudentDialog {classId} {month} studentId={report.editing.studentId} part={report.editing.part} onsaved={() => void report.refreshOverview()} onclose={() => report.close()} />
  {/if}
{:else if report.status === LoadStatus.FORBIDDEN}
  <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
{:else if report.status === LoadStatus.NOT_FOUND}
  <EmptyState title={ClassText.NOT_FOUND_TITLE} message={ClassText.NOT_FOUND_MESSAGE} />
{:else if report.status === LoadStatus.UNAVAILABLE}
  <ErrorState title={ClassReportText.FAILED} onretry={() => report.load()} />
{:else}
  <InlineLoader label={ClassReportText.LOADING} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    gap: var(--space-3);
    align-items: center;
    margin-block-end: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }
</style>
