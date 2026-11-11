<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepGenerateAnywayDialog from "#lib/components/iep/IepGenerateAnywayDialog.svelte";
  import IepPeriodTable from "#lib/components/iep/IepPeriodTable.svelte";
  import { ErrorState, InlineLoader, SegmentedControl } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepPeriodText, IepReportText } from "#lib/constants/copy.ts";
  import type { IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { iepReportRoute, Route } from "#lib/constants/routes.ts";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { IepPeriodsState } from "#lib/stores/iep-report-periods.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { SEMESTER_TYPES, type PeriodRow } from "#lib/utils/iep-period.ts";
  import { REPORT_TYPE_LABEL, canWriteReports } from "#lib/utils/iep-report.ts";

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  const mayWrite = $derived(canWriteReports(session.user?.permissions ?? []));
  const mayManage = $derived(session.user?.permissions.includes(Permission.IEP_MANAGE) ?? false);
  const state = new IepPeriodsState(studentId, schoolToday, SEMESTER_TYPES);
  const options = SEMESTER_TYPES.map((value) => ({ value, label: REPORT_TYPE_LABEL[value] }));
  const student = useIepStudent();

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  onMount(() => {
    student.markStale();
    if (allowed) state.load();
  });

  function open(row: PeriodRow) {
    if (row.report) void goto(iepReportRoute(studentId, row.report.id));
  }

  async function generate(row: PeriodRow) {
    const report = await state.generate(row);
    if (report) void goto(iepReportRoute(studentId, report.id));
  }
</script>

{#if allowed}
  <section class="page">
    <SegmentedControl id="iep-semester-type" legend={IepPeriodText.TYPES_LEGEND} {options} value={state.type} onchange={(value: IepReportType) => state.setType(value)} />
    {#if state.status === LoadStatus.OK}
      <IepPeriodTable {state} {mayWrite} {mayManage} caption={IepPeriodText.CAPTION_SEMESTER} ongenerate={generate} onopen={(row) => open(row)} />
      <IepGenerateAnywayDialog {state} ongenerated={(id) => void goto(iepReportRoute(studentId, id))} />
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
</style>
