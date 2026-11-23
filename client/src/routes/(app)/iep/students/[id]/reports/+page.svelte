<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import IepReportTable from "#lib/components/iep/IepReportTable.svelte";
  import IepRunningReportCard from "#lib/components/iep/IepRunningReportCard.svelte";
  import IepSchoolYearReports from "#lib/components/iep/IepSchoolYearReports.svelte";
  import { schoolToday } from "#lib/stores/attendance-day.svelte.ts";
  import { ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportQuery } from "#lib/constants/api.ts";
  import { IepPeriodText, IepReportText, IepRunningText } from "#lib/constants/copy.ts";
  import { ALL_REPORT_STATUSES, ALL_REPORT_TYPES, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { IepRunningReportsState } from "#lib/stores/iep-running-reports.svelte.ts";
  import { useIepStudent } from "#lib/stores/iep-student-context.ts";
  import { IepReportsState } from "#lib/stores/iep-reports.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { REPORT_STATUS_LABEL, REPORT_TYPE_OPTIONS, STUDENT_REPORT_COLUMNS, canWriteReports } from "#lib/utils/iep-report.ts";
  import { monthRows } from "#lib/utils/iep-running.ts";
  import { planHasWeeks } from "#lib/utils/iep.ts";

  const studentId = page.params.id ?? "";
  const allowed = $derived(session.user?.permissions.includes(Permission.IEP_READ) ?? false);
  // The type a link asked for, when it names one that exists.
  const asked = Object.values(IepReportType).find((type) => type === page.url.searchParams.get(IepReportQuery.REPORT_TYPE));
  const state = new IepReportsState(studentId, asked ?? ALL_REPORT_TYPES);
  const running = new IepRunningReportsState(studentId);
  const typeOptions: { value: IepReportType | typeof ALL_REPORT_TYPES; label: string }[] = [{ value: ALL_REPORT_TYPES, label: IepReportText.ALL_TYPES }, ...REPORT_TYPE_OPTIONS];
  const statusOptions: { value: IepReportStatus | typeof ALL_REPORT_STATUSES; label: string }[] = [{ value: ALL_REPORT_STATUSES, label: IepPeriodText.ALL_STATUSES }, ...Object.values(IepReportStatus).map((value) => ({ value, label: REPORT_STATUS_LABEL[value] }))];

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });

  const student = useIepStudent();

  // The week looked at, with the reports its week, its month and its semester have. They are made by the system.
  const plan = $derived(student.design?.plan ?? null);
  const hasWeeks = $derived(plan !== null && planHasWeeks(student.design!.plan_status));
  const mayWrite = $derived(canWriteReports(session.user?.permissions ?? []));
  const reload = async () => {
    if (plan) await running.load(plan, student.isThisWeek);
    await state.load();
  };

  $effect(() => {
    if (allowed && plan && hasWeeks) void running.load(plan, student.isThisWeek);
  });

  onMount(() => {
    student.markStale();
    if (allowed) state.load();
  });
</script>

{#if allowed}
  <section class="page">
    {#if hasWeeks}
      <section class="running" aria-label={IepRunningText.LABEL}>
        {#if running.status === LoadStatus.OK}
          {#each running.slots as slot (slot.type)}
            <IepRunningReportCard
              {studentId}
              {slot}
              report={running.detailOf(slot)}
              {mayWrite}
              saving={running.saving !== null && running.saving === slot.item?.id}
              emptyHint={slot.item === null && slot.type === IepReportType.WEEKLY ? IepRunningText.NO_WEEK_HINT : IepRunningText.NO_REPORT_HINT}
              onsend={(report) => running.send(report, reload)}
            />
          {/each}
        {:else if running.status === LoadStatus.UNAVAILABLE || running.status === LoadStatus.FORBIDDEN || running.status === LoadStatus.NOT_FOUND}
          <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => plan && running.load(plan, student.isThisWeek)} />
        {:else}
          <InlineLoader label={IepReportText.LOADING} />
        {/if}
      </section>
      {#if running.status === LoadStatus.OK && student.calendar.length > 0}
        <section class="year" aria-labelledby="iep-school-year">
          <h2 id="iep-school-year">{IepRunningText.SCHOOL_YEAR}</h2>
          <IepSchoolYearReports {studentId} rows={monthRows(student.calendar, running.items, schoolToday())} />
        </section>
      {/if}
    {/if}
    <h2>{IepRunningText.HISTORY}</h2>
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

  .running {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h2 {
    margin: 0;
    font-size: var(--text-lg);
  }

  .year {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }
</style>
