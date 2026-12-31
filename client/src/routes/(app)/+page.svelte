<script lang="ts">
  import { untrack } from "svelte";
  import IepWork from "#lib/components/dashboard/IepWork.svelte";
  import AuditSummary from "#lib/components/dashboard/AuditSummary.svelte";
  import ObservationSummary from "#lib/components/dashboard/ObservationSummary.svelte";
  import WaitingReports from "#lib/components/class-report/WaitingReports.svelte";
  import SchoolSummary from "#lib/components/dashboard/SchoolSummary.svelte";
  import { Page, PageHeader } from "#lib/components/ui/index.ts";
  import { NavLabel } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { AuditSummaryState } from "#lib/stores/audit-summary.svelte.ts";
  import { holidays } from "#lib/stores/holidays.svelte.ts";
  import { IepWorkState } from "#lib/stores/iep-work.svelte.ts";
  import { ObservationSummaryState } from "#lib/stores/observation-summary.svelte.ts";
  import { SchoolSummaryState } from "#lib/stores/school-summary.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { WaitingReportsState } from "#lib/stores/waiting-reports.svelte.ts";
  import { reportParts } from "#lib/utils/report-tabs.ts";
  import { showsAttendanceDashboard, showsIepWork } from "#lib/utils/dashboard.ts";

  // Those who assign observations get the overview of them, whatever else they hold.
  const canSeeObservations = session.user?.permissions.includes(Permission.OBSERVATION_MANAGE) ?? false;
  const canSeeAttendance = session.user ? showsAttendanceDashboard(session.user) : false;
  const canSeeAudit = session.user?.permissions.includes(Permission.AUDIT_READ) ?? false;
  // The SE teacher sees the students whose evidence of this week is still to write.
  const canSeeIepWork = session.user ? showsIepWork(session.user) : false;
  // The same list as on Reports: what waits for the person.
  const reports = reportParts(session.user?.permissions ?? []);
  const hasReports = reports.classes || reports.iep;
  const iepWork = new IepWorkState();
  const waitingReports = new WaitingReportsState(reports);
  const observationSummary = new ObservationSummaryState();
  const auditSummary = new AuditSummaryState();
  const summary = new SchoolSummaryState(session.user?.permissions ?? []);

  // The day shown depends on the holidays, so the page waits for them. The shell loads them as soon as the user is in.
  $effect(() => {
    if (!canSeeAttendance) return;
    void holidays.ensureLoaded();
    if (holidays.loaded) untrack(() => summary.load());
  });

  $effect(() => {
    if (canSeeObservations) untrack(() => observationSummary.load());
  });
  $effect(() => {
    if (hasReports) untrack(() => waitingReports.load());
  });
  $effect(() => {
    if (canSeeIepWork) untrack(() => iepWork.load());
  });
  $effect(() => {
    if (canSeeAudit) untrack(() => auditSummary.load());
  });
</script>

<Page>
  <PageHeader title={NavLabel.DASHBOARD} />

  {#if hasReports}
    <WaitingReports waiting={waitingReports} />
  {/if}

  {#if canSeeAttendance}
    <SchoolSummary {summary} />
  {/if}

  {#if canSeeIepWork || canSeeObservations || canSeeAudit}
    <div class="cards">
      {#if canSeeIepWork}
        <IepWork work={iepWork} />
      {/if}
      {#if canSeeObservations}
        <ObservationSummary summary={observationSummary} />
      {/if}
      {#if canSeeAudit}
        <AuditSummary summary={auditSummary} />
      {/if}
    </div>
  {/if}
</Page>

<style lang="scss">
  .cards {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: start;
    gap: var(--space-4);

    @include below-desktop {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    @include mobile {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
