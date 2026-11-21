<script lang="ts">
  import { onMount } from "svelte";
  import IepReportTable from "#lib/components/iep/IepReportTable.svelte";
  import { ErrorState, InlineLoader, SegmentedControl, Select } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { IepReportText, IepReviewQueueText } from "#lib/constants/copy.ts";
  import { ALL_REPORT_TYPES, IepReportType, IepReviewStage } from "#lib/constants/iep.ts";
  import { IepReviewQueueState } from "#lib/stores/iep-review-queue.svelte.ts";
  import { REVIEW_QUEUE_COLUMNS, REVIEW_QUEUE_EMPTY, REVIEW_QUEUE_TABS, REVIEW_STAGE_LABEL, reviewTypeOptions } from "#lib/utils/iep-report.ts";

  // `stages` are the reviews the person holds: one, or both.
  let { stages }: { stages: readonly IepReviewStage[] } = $props();

  // The stage is the first the person holds; the choice between two is theirs afterwards.
  // svelte-ignore state_referenced_locally
  const queue = new IepReviewQueueState(stages[0] ?? IepReviewStage.COORDINATOR);
  const typeOptions = $derived<{ value: IepReportType | typeof ALL_REPORT_TYPES; label: string }[]>([{ value: ALL_REPORT_TYPES, label: IepReportText.ALL_TYPES }, ...reviewTypeOptions(queue.stage)]);
  const stageOptions = $derived(stages.map((stage) => ({ value: stage, label: REVIEW_STAGE_LABEL[stage] })));

  onMount(() => {
    void queue.load();
  });
</script>

<section class="review" aria-label={IepReviewQueueText.CAPTION}>
  <div class="bar">
    <SegmentedControl id="iep-review-queue" legend={IepReviewQueueText.TABS_LABEL} options={REVIEW_QUEUE_TABS} value={queue.queue} onchange={(value) => queue.setQueue(value)} />
    <div class="filters">
      {#if stages.length > 1}
        <Select id="iep-review-stage" label={IepReviewQueueText.STAGE_LABEL} hideLabel options={stageOptions} value={queue.stage} onchange={(value) => queue.setStage(value)} />
      {/if}
      <Select id="iep-review-type" label={IepReportText.TYPE_LABEL} hideLabel options={typeOptions} value={queue.type} onchange={(value) => queue.setType(value)} />
    </div>
  </div>
  {#if queue.status === LoadStatus.OK && queue.data && queue.slice}
    <IepReportTable
      id="iep-review"
      items={queue.data.items}
      columns={REVIEW_QUEUE_COLUMNS}
      caption={IepReviewQueueText.CAPTION}
      empty={REVIEW_QUEUE_EMPTY[queue.queue]}
      slice={queue.slice}
      pageSize={queue.pageSize}
      onpage={(page) => queue.goTo(page)}
      onpagesize={(size) => queue.setPageSize(size)}
    />
  {:else if queue.status === LoadStatus.UNAVAILABLE || queue.status === LoadStatus.FORBIDDEN || queue.status === LoadStatus.NOT_FOUND}
    <ErrorState title={IepReviewQueueText.FAILED_TITLE} onretry={() => queue.load()} />
  {:else}
    <InlineLoader label={IepReviewQueueText.LOADING} />
  {/if}
</section>

<style lang="scss">
  .review {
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

  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
  }
</style>
