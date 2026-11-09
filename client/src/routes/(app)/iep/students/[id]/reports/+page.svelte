<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportGenerateDialog from "#lib/components/iep/IepReportGenerateDialog.svelte";
  import IepReportTable from "#lib/components/iep/IepReportTable.svelte";
  import { Button, ErrorState, InlineLoader, SegmentedControl } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportQuery } from "#lib/constants/api.ts";
  import { IepReportListText, IepReportText } from "#lib/constants/copy.ts";
  import type { IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepReportRoute, Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepReportsState } from "#lib/stores/iep-reports.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_EMPTY_LABEL, REPORT_TYPE_OPTIONS, STUDENT_TYPE_REPORT_COLUMNS, canWriteReports, parseReportType, reportsListHref } from "#lib/utils/iep-report.ts";

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const mayWrite = $derived(canWriteReports(session.user?.permissions ?? []));
  const state = new IepReportsState(studentId, schoolToday, parseReportType(page.url.searchParams.get(IepReportQuery.REPORT_TYPE)));

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  const student = useIepStudent();

  onMount(() => {
    student.markStale();
    if (allowed) state.load();
  });

  // The address keeps the type, so a report's back link and a reload come back to the same list.
  function pick(type: IepReportType) {
    void goto(reportsListHref(studentId, type), { replaceState: true });
    void state.setListType(type);
  }

  async function generate() {
    const report = await state.generate();
    if (report) void goto(iepReportRoute(studentId, report.id));
  }
</script>

{#snippet actions()}
  <SegmentedControl id="iep-report-type" legend={IepReportListText.TYPES} options={REPORT_TYPE_OPTIONS} value={state.listType} onchange={pick} />
  {#if mayWrite}
    <Button label={IepReportText.GENERATE} disabled={student.noEvidenceYet} onclick={() => state.openGenerate()} />
  {/if}
{/snippet}

{#if allowed}
  <section class="page">
    <div class="bar">{@render actions()}</div>
    {#if state.status === LoadStatus.OK && state.data && state.slice}
      <IepReportTable
        id="iep-reports"
        items={state.data.items}
        columns={STUDENT_TYPE_REPORT_COLUMNS}
        caption={IepReportText.CAPTION}
        empty={REPORT_EMPTY_LABEL[state.listType]}
        slice={state.slice}
        pageSize={state.pageSize}
        onpage={(page) => state.goTo(page)}
        onpagesize={(size) => state.setPageSize(size)}
      />
    {:else if state.status === LoadStatus.UNAVAILABLE || state.status === LoadStatus.FORBIDDEN || state.status === LoadStatus.NOT_FOUND}
      <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => state.load()} />
    {:else}
      <InlineLoader label={IepReportText.LOADING} />
    {/if}
    <IepReportGenerateDialog {state} ongenerate={generate} />
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
</style>
