<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import IepReportTable from "#lib/components/iep/IepReportTable.svelte";
  import { ErrorState, InlineLoader, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportText } from "#lib/constants/copy.ts";
  import { IepReportQueue, IepReportType, IepReviewStage } from "#lib/constants/iep.ts";
  import { Route } from "#lib/constants/routes.ts";
  import { ALL_REPORT_TYPES, IepReportQueueState } from "#lib/stores/iep-report-queue.svelte.ts";
  import { session } from "#lib/stores/session.svelte.ts";
  import { QUEUE_LABEL, QUEUE_REPORT_COLUMNS, REPORT_TYPE_LABEL, STAGE_LABEL, reviewStages } from "#lib/utils/iep-report.ts";

  const stages = $derived(reviewStages(session.user?.permissions ?? []));
  const allowed = $derived(stages.length > 0);
  const queue = new IepReportQueueState(reviewStages(session.user?.permissions ?? [])[0] ?? IepReviewStage.COORDINATOR);

  const queueOptions = Object.values(IepReportQueue).map((value) => ({ value, label: QUEUE_LABEL[value] }));
  type TypeFilter = IepReportType | typeof ALL_REPORT_TYPES;
  const typeOptions: { value: TypeFilter; label: string }[] = [{ value: ALL_REPORT_TYPES, label: IepReportText.ALL_TYPES }, ...Object.values(IepReportType).map((value) => ({ value, label: REPORT_TYPE_LABEL[value] }))];
  const stageOptions = $derived(stages.map((value) => ({ value, label: STAGE_LABEL[value] })));

  // Someone who reviews nothing goes back to the students.
  $effect(() => {
    if (session.user && !allowed) void goto(Route.IEP, { replaceState: true });
  });

  onMount(() => {
    if (allowed) queue.load();
  });

</script>

{#if allowed}
  <div class="bar">
    {#if stageOptions.length > 1}
      <Select id="report-stage" label={IepReportText.STAGE_LABEL} options={stageOptions} value={queue.stage} onchange={(value) => queue.setStage(value)} />
    {/if}
    <Select id="report-queue" label={IepReportText.QUEUE_LABEL} options={queueOptions} value={queue.queue} onchange={(value) => queue.setQueue(value)} />
    <Select id="report-type" label={IepReportText.TYPE_LABEL} options={typeOptions} value={queue.type} onchange={(value) => queue.setType(value)} />
  </div>
  {#if queue.status === LoadStatus.OK && queue.data && queue.slice}
    <IepReportTable
      id="iep-report-queue"
      items={queue.data.items}
      columns={QUEUE_REPORT_COLUMNS}
      caption={IepReportText.QUEUE_CAPTION}
      empty={IepReportText.QUEUE_EMPTY}
      slice={queue.slice}
      pageSize={queue.pageSize}
      onpage={(page) => queue.goTo(page)}
      onpagesize={(size) => queue.setPageSize(size)}
    />
  {:else if queue.status === LoadStatus.UNAVAILABLE || queue.status === LoadStatus.FORBIDDEN || queue.status === LoadStatus.NOT_FOUND}
    <ErrorState title={IepReportText.FAILED_TITLE} onretry={() => queue.load()} />
  {:else}
    <InlineLoader label={IepReportText.LOADING} />
  {/if}
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--space-3);
  }
</style>
