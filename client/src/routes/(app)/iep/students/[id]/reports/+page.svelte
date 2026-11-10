<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportTable from "#lib/components/iep/IepReportTable.svelte";
  import { ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportQuery } from "#lib/constants/api.ts";
  import { IepPeriodText, IepReportText } from "#lib/constants/copy.ts";
  import { ALL_REPORT_STATUSES, ALL_REPORT_TYPES, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepReportsState } from "#lib/stores/iep-reports.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_TYPE_OPTIONS, STUDENT_REPORT_COLUMNS } from "#lib/utils/iep-report.ts";

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  // The type a link asked for, when it names one that exists.
  const asked = Object.values(IepReportType).find((type) => type === page.url.searchParams.get(IepReportQuery.REPORT_TYPE));
  const state = new IepReportsState(studentId, asked ?? ALL_REPORT_TYPES);
  const typeOptions: { value: IepReportType | typeof ALL_REPORT_TYPES; label: string }[] = [{ value: ALL_REPORT_TYPES, label: IepReportText.ALL_TYPES }, ...REPORT_TYPE_OPTIONS];
  const statusOptions: { value: IepReportStatus | typeof ALL_REPORT_STATUSES; label: string }[] = [{ value: ALL_REPORT_STATUSES, label: IepPeriodText.ALL_STATUSES }, ...Object.values(IepReportStatus).map((value) => ({ value, label: REPORT_STATUS_LABEL[value] }))];

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  const student = useIepStudent();

  onMount(() => {
    student.markStale();
    if (allowed) state.load();
  });
</script>

{#if allowed}
  <section class="page">
    <div class="bar">
      <Select id="iep-reports-type" label={IepReportText.TYPE_LABEL} options={typeOptions} value={state.type} onchange={(value) => state.setType(value)} />
      <Select id="iep-reports-status" label={IepPeriodText.STATUS_LABEL} options={statusOptions} value={state.reportStatus} onchange={(value) => state.setReportStatus(value)} />
    </div>
    {#if state.status === LoadStatus.OK && state.data && state.slice}
      <IepReportTable
        id="iep-reports"
        items={state.data.items}
        columns={STUDENT_REPORT_COLUMNS}
        caption={IepReportText.CAPTION}
        empty={IepReportText.EMPTY}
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
    align-items: flex-end;
    gap: var(--space-3);
  }
</style>
