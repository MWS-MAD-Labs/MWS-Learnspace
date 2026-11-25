<script lang="ts">
  import { onMount } from "svelte";
  import { Badge, Card } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepTimelineText } from "#lib/constants/copy.ts";
  import { iepReportRoute } from "#lib/constants/routes.ts";
  import { IepSemesterReportsState } from "#lib/stores/iep-semester-reports.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_STATUS_TONE, REPORT_TYPE_LABEL, reportPeriodShort } from "#lib/utils/iep-report.ts";

  // The Mid Semester and Semester reports of the student, with where each stands and the way to it.
  let { studentId }: { studentId: string } = $props();
  // svelte-ignore state_referenced_locally
  const state = new IepSemesterReportsState(studentId);

  onMount(() => {
    void state.load();
  });
</script>

{#if state.status === LoadStatus.OK}
  <Card>
    <section class="reports" aria-labelledby="semester-reports-title">
      <h2 id="semester-reports-title">{IepTimelineText.SEMESTER_REPORTS}</h2>
      {#if state.items.length === 0}
        <p class="muted">{IepTimelineText.NO_SEMESTER_REPORTS}</p>
      {:else}
        <ul>
          {#each state.items as item (item.id)}
            <li>
              <span class="name">{REPORT_TYPE_LABEL[item.report_type]}</span>
              <span class="muted">{reportPeriodShort(item.period_start, item.period_end)}</span>
              <Badge label={REPORT_STATUS_LABEL[item.status]} tone={REPORT_STATUS_TONE[item.status]} />
              <a class="open" href={iepReportRoute(studentId, item.id)}>{IepTimelineText.OPEN}</a>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  </Card>
{/if}

<style lang="scss">
  .reports {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  h2 {
    margin: 0;
    font-size: var(--text-md);
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .name {
    font-weight: 600;
  }

  .muted {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  .open {
    color: var(--color-primary);
    font-weight: 600;
  }
</style>
