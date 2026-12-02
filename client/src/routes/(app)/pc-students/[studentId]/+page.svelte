<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import PcMonthlyForm from "#lib/components/pc-mentor/PcMonthlyForm.svelte";
  import PcPeriodForm from "#lib/components/pc-mentor/PcPeriodForm.svelte";
  import { EmptyState, ErrorState, IconLink, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { ArrowLeft } from "@lucide/svelte";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { PeriodKind } from "#lib/constants/class-report.ts";
  import { PcMentorText } from "#lib/constants/copy.ts";
  import { Permission } from "#lib/constants/permissions.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { PcReportState, PcStudentsState } from "#lib/stores/pc-mentor.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { parseReportValue, reportOptionLabel, reportValue } from "#lib/utils/pc-mentor.ts";

  // The Passion part of one report of a student of a PC room: the report is chosen from the ones the class has, and the address says which.
  const studentId = $derived(page.params.studentId ?? "");
  const allowed = $derived(session.user?.permissions.includes(Permission.PC_MENTOR) ?? false);
  const students = new PcStudentsState();
  const student = $derived(students.student(studentId));
  const options = $derived((student?.reports ?? []).map((report) => ({ value: reportValue(report), label: reportOptionLabel(report) })));
  const chosen = $derived(parseReportValue(page.url.searchParams.get("report")) ?? (student?.reports[0] ? { kind: student.reports[0].kind, key: student.reports[0].key } : null));
  const report = $derived(chosen ? new PcReportState(studentId, chosen.kind as "MONTHLY" | PeriodKind, chosen.key) : null);

  $effect(() => {
    if (session.user && !allowed) void goto(Route.HOME, { replaceState: true });
  });
  $effect(() => {
    const current = report;
    if (current) void current.load();
  });

  onMount(() => {
    if (allowed) void students.load();
  });

  const pick = (value: string) => goto(`${Route.PC_STUDENTS}/${studentId}?report=${encodeURIComponent(value)}`, { replaceState: true });
</script>

<svelte:head><title>{student?.full_name ?? PcMentorText.TITLE}</title></svelte:head>

{#if allowed}
  <section class="page">
    <IconLink href={Route.PC_STUDENTS} label={PcMentorText.BACK} icon={ArrowLeft} />
    {#if students.status === LoadStatus.LOADING}
      <InlineLoader label={PcMentorText.LOADING} />
    {:else if students.status !== LoadStatus.OK}
      <ErrorState title={PcMentorText.FAILED} onretry={() => students.load()} />
    {:else if !student}
      <EmptyState title={PcMentorText.NOT_MENTOR_TITLE} message={PcMentorText.NOT_MENTOR_MESSAGE} />
    {:else}
      <h1>{student.full_name}</h1>
      <p class="muted">{student.class.name}. {PcMentorText.PASSION_ONLY}</p>
      {#if options.length === 0}
        <EmptyState title={PcMentorText.REPORT} message={PcMentorText.NO_REPORTS} />
      {:else}
        <Select id="pc-report" label={PcMentorText.REPORT} {options} value={chosen ? reportValue({ kind: chosen.kind, key: chosen.key }) : undefined} onchange={pick} />
        {#if report}
         {#key report}
          {#if report.status === LoadStatus.LOADING}
            <InlineLoader label={PcMentorText.LOADING_REPORT} />
          {:else if report.status !== LoadStatus.OK}
            <ErrorState title={PcMentorText.FAILED_REPORT} onretry={() => report.load()} />
          {:else}
            {#if !report.canWrite}<p class="muted" role="status">{PcMentorText.READ_ONLY}</p>{/if}
            {#if report.monthly}
              {#if report.monthly.subjects.length === 0}<EmptyState title={PcMentorText.REPORT} message={PcMentorText.NO_PASSION} />{:else}<PcMonthlyForm {report} />{/if}
            {:else if report.period}
              {#if report.period.activities.length === 0}<EmptyState title={PcMentorText.REPORT} message={PcMentorText.NO_PASSION} />{:else}<PcPeriodForm {report} />{/if}
            {/if}
          {/if}
         {/key}
        {/if}
      {/if}
    {/if}
  </section>
{/if}

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  h1,
  p {
    margin: 0;
  }

  .muted {
    color: var(--color-text-muted);
  }
</style>
