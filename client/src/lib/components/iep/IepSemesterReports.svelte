<script lang="ts">
  import { onMount } from "svelte";
  import { Card } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepTimelineText } from "#lib/constants/copy.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import { REPORT_TYPE_LABEL, reportPeriodShort } from "#lib/utils/iep-report.ts";
  import IepReportPanel from "./IepReportPanel.svelte";

  // The Mid Semester and Semester reports of the student, each told where it stands, with its narrative, its review trail and its delivery to the
  // guardians: the one of the semester goes to them by itself at the end of the semester.
  let { studentId, sheetHref }: { studentId: string; sheetHref: string } = $props();
  // svelte-ignore state_referenced_locally
  const state = new IepSemesterReportsState(studentId);

  onMount(() => {
    void state.load();
  });
</script>

{#if state.status === LoadStatus.OK}
  <section class="reports" id="semester-reports" aria-label={IepTimelineText.SEMESTER_REPORTS}>
    {#if state.items.length === 0}
      <Card><p class="muted">{IepTimelineText.NO_SEMESTER_REPORTS}</p></Card>
    {:else}
      {#each state.items as item (item.id)}
        <Card>
          <article class="report" id="report-{item.id}" aria-label="{REPORT_TYPE_LABEL[item.report_type]} {reportPeriodShort(item.period_start, item.period_end)}">
            <header class="head">
              <h2>{REPORT_TYPE_LABEL[item.report_type]}</h2>
              <span class="muted">{reportPeriodShort(item.period_start, item.period_end)}</span>
            </header>
            <IepReportPanel {studentId} report={{ id: item.id, status: item.status }} withNarrative sheet={{ href: sheetHref }} />
          </article>
        </Card>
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

  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    scroll-margin-top: var(--space-4);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
