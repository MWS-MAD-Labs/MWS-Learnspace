<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { page } from "$app/state";
  import IepReportPanel from "#lib/components/iep/IepReportPanel.svelte";
  import IepWeekReviewBar from "#lib/components/iep/IepWeekReviewBar.svelte";
  import IepWeekDocument from "#lib/components/iep/IepWeekDocument.svelte";
  import { IepReportState } from "#lib/stores/iep-report.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";

  // The week of the IEP as a document of numbered sections: the evidence of the week, its notes, files and versions, and under them the
  // report the week makes. The decision on that report and the way to look at it are at the top of the page, so the one report is read here once
  // and given to both. The plan of the month has its own tab.
  const student = useIepStudent();
  const design = $derived(student.design);
  const studentId = $derived(page.params.id ?? "");
  const plan = $derived(student.plans.find((item) => item.id === student.design?.plan?.id) ?? null);
  const found = $derived(plan?.units.find((unit) => unit.week_starting === student.weekLooked)?.report ?? null);
  const reportState = $derived(found ? new IepReportState(found.id) : null);

  $effect(() => {
    const current = reportState;
    if (current) untrack(() => void current.load());
  });

  onMount(() => {
    void student.refreshIfStale();
  });
</script>

{#snippet report()}
  <IepReportPanel {studentId} state={reportState} />
{/snippet}

{#snippet review()}
  <IepWeekReviewBar state={reportState} {studentId} narrative={false} />
{/snippet}

{#if design}
  <IepWeekDocument {report} {review} />
{/if}
