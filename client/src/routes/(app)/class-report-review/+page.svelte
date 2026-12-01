<script lang="ts">
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { Badge, EmptyState, ErrorState, InlineLoader, PageHeader, Pagination, SegmentedControl, Select, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { ClassReportQueueText, ClassReportQueueStage, STATUS_LABEL } from "#lib/constants/class-report.ts";
  import { ClassText } from "#lib/constants/copy.ts";
  import { classMidReportRoute, classMonthlyReportRoute, Route } from "#lib/constants/routes.ts";
  import { PERIOD_KIND_CONFIG, PeriodKind } from "#lib/constants/class-report.ts";
  import { ClassReportQueueState } from "#lib/stores/class-report-queue.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { monthLabel, QUEUE_COLUMNS, QUEUE_EMPTY, QUEUE_STAGE_LABEL, QUEUE_TABS, queueStages, statusTone } from "#lib/utils/class-report.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  // The reviews the person holds: one, or both. Someone who holds none has no business here, and goes home.
  const stages = $derived(queueStages(session.user?.permissions ?? []));
  // svelte-ignore state_referenced_locally
  const queue = new ClassReportQueueState(stages[0] ?? ClassReportQueueStage.COORDINATOR);
  const stageOptions = $derived(stages.map((stage) => ({ value: stage, label: QUEUE_STAGE_LABEL[stage] })));

  onMount(() => {
    if (session.user && stages.length === 0) void goto(Route.HOME, { replaceState: true });
    else void queue.load();
  });
</script>

<section class="page">
  <PageHeader title={ClassReportQueueText.TITLE} />
  {#if stages.length === 0}
    <EmptyState title={ClassText.FORBIDDEN_TITLE} message={ClassText.FORBIDDEN_MESSAGE} />
  {:else}
    <div class="bar">
      <SegmentedControl id="class-report-queue" legend={ClassReportQueueText.TABS_LABEL} options={QUEUE_TABS} value={queue.queue} onchange={(value) => queue.setQueue(value)} />
      {#if stages.length > 1}
        <Select id="class-report-stage" label={ClassReportQueueText.STAGE_LABEL} hideLabel options={stageOptions} value={queue.stage} onchange={(value) => queue.setStage(value)} />
      {/if}
    </div>
    {#if queue.status === LoadStatus.OK && queue.data && queue.slice}
      {#if queue.slice.total === 0}
        <EmptyState title={QUEUE_EMPTY[queue.queue]} />
      {:else}
        <Table columns={QUEUE_COLUMNS} rows={queue.data.items} rowKey={(item) => `${item.class.id}-${item.kind}-${item.month}`} caption={ClassReportQueueText.CAPTION}>
          {#snippet cell(item, column)}
            {#if column.key === "class"}
              <a class="link" href={item.kind === "MONTHLY" || !item.semester_id ? classMonthlyReportRoute(item.class.id, item.month) : classMidReportRoute(item.class.id, item.semester_id, PeriodKind[item.kind])}>{item.class.name}</a>
              <span class="muted">{item.class.grade_name}</span>
            {:else if column.key === "month"}
              {item.kind === "MONTHLY" ? monthLabel(item.month) : PERIOD_KIND_CONFIG[PeriodKind[item.kind]].title}
            {:else if column.key === "status"}
              <Badge label={STATUS_LABEL[item.status]} tone={statusTone(item.status)} />
            {:else}
              <span title={formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE)}>{formatSchoolDateTime(item.updated_at, SCHOOL_TIME_ZONE)}</span>
            {/if}
          {/snippet}
        </Table>
        <Pagination id="class-report-queue-page" slice={queue.slice} pageSize={queue.pageSize} onpage={(page) => queue.goTo(page)} onpagesize={(size) => queue.setPageSize(size)} />
      {/if}
    {:else if queue.status === LoadStatus.UNAVAILABLE || queue.status === LoadStatus.FORBIDDEN || queue.status === LoadStatus.NOT_FOUND}
      <ErrorState title={ClassReportQueueText.FAILED} onretry={() => queue.load()} />
    {:else}
      <InlineLoader label={ClassReportQueueText.LOADING} />
    {/if}
  {/if}
</section>

<style lang="scss">
  .page {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .link {
    color: var(--color-primary);
    font-weight: 600;
    text-decoration: none;

    &:hover,
    &:focus-visible {
      text-decoration: underline;
    }
  }

  .muted {
    margin-left: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
