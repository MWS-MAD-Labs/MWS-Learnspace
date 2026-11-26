<script lang="ts">
  import { onMount } from "svelte";
  import { Card } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepTimelineText } from "#lib/constants/copy.ts";
  import { IepReportType } from "#lib/constants/iep.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import IepSemesterReport from "./IepSemesterReport.svelte";

  // The Mid Semester and Semester reports of the student, each told where it stands, with its narrative, its review trail and its delivery to the
  // guardians: the one of the semester goes to them by itself at the end of the semester.
  // `type` is the one report of the page: the middle of the semester or the whole of it, each on a tab of its own.
  let { studentId, sheetHref, type }: { studentId: string; sheetHref: string; type: IepReportType } = $props();
  // svelte-ignore state_referenced_locally
  const state = new IepSemesterReportsState(studentId);

  const shown = $derived(state.items.filter((item) => item.report_type === type));

  onMount(() => {
    void state.load();
  });
</script>

{#if state.status === LoadStatus.OK}
  <section class="reports" id="semester-reports" aria-label={IepTimelineText.SEMESTER_REPORTS}>
    {#if shown.length === 0}
      <Card><p class="muted">{IepTimelineText.NO_SEMESTER_REPORTS}</p></Card>
    {:else}
      {#each shown as item (item.id)}
        <IepSemesterReport {studentId} {item} {sheetHref} />
      {/each}
    {/if}
  </section>
{/if}

<style lang="scss">
  .reports {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
