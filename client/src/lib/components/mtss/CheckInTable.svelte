<script lang="ts">
  import { Pencil } from "@lucide/svelte";
  import { Badge, IconButton, LongText, Pagination, Table } from "#lib/components/ui/index.ts";
  import { CheckInText, ClassText, InterventionDetailText, PlanStatusText } from "#lib/constants/copy.ts";
  import { CheckInColumn, PlanStatus } from "#lib/constants/mtss.ts";
  import { BadgeTone, ButtonVariant, IconButtonSize, type TableColumn } from "#lib/constants/ui.ts";
  import { SKIP_REASON_LABEL, WEEKLY_FOCUS_LABEL, checkInValueLabel } from "#lib/utils/mtss-check-in.ts";
  import type { ListPageState } from "#lib/stores/list-page.svelte.ts";
  import { checkInPlan } from "#lib/utils/mtss-plan.ts";
  import { paginate } from "#lib/utils/table.ts";
  import { shortDateLabel } from "#lib/utils/school-date.ts";
  import type { MtssCheckIn, MtssIntervention } from "#lib/validation/mtss.ts";

  let { intervention, checkIns, today, paging, onedit }: { intervention: MtssIntervention; checkIns: readonly MtssCheckIn[]; today: string; paging: ListPageState; onedit: (checkIn: MtssCheckIn) => void } = $props();

  const plan = $derived(checkInPlan(intervention, checkIns, today));
  const slice = $derived(paginate(plan.rows, paging.at(plan.rows.length), paging.perPage));
  const STATUS: Record<PlanStatus, { label: PlanStatusText; tone: BadgeTone }> = {
    [PlanStatus.DONE]: { label: PlanStatusText.DONE, tone: BadgeTone.SUCCESS },
    [PlanStatus.SKIPPED]: { label: PlanStatusText.SKIPPED, tone: BadgeTone.NEUTRAL },
    [PlanStatus.DUE]: { label: PlanStatusText.DUE, tone: BadgeTone.WARNING },
    [PlanStatus.OVERDUE]: { label: PlanStatusText.OVERDUE, tone: BadgeTone.DANGER },
    [PlanStatus.UPCOMING]: { label: PlanStatusText.UPCOMING, tone: BadgeTone.INFO },
  };
  const columns = $derived<readonly TableColumn[]>([
    { key: CheckInColumn.DUE, label: PlanStatusText.COLUMN_DUE },
    { key: CheckInColumn.DATE, label: PlanStatusText.COLUMN_DATE },
    { key: CheckInColumn.STATUS, label: PlanStatusText.COLUMN_STATUS },
    { key: CheckInColumn.VALUE, label: CheckInText.COLUMN_VALUE },
    { key: CheckInColumn.REASON, label: CheckInText.COLUMN_REASON },
    { key: CheckInColumn.FOCUS, label: CheckInText.COLUMN_FOCUS },
    { key: CheckInColumn.NOTE, label: CheckInText.COLUMN_NOTE },
    { key: CheckInColumn.AUTHOR, label: CheckInText.COLUMN_AUTHOR },
    ...(checkIns.some((checkIn) => checkIn.can_edit) ? [{ key: CheckInColumn.ACTIONS, label: CheckInText.COLUMN_ACTIONS, accessibleLabel: CheckInText.COLUMN_ACTIONS }] : []),
  ]);
</script>

{#if plan.rows.length === 0}
  <p class="muted">{InterventionDetailText.HISTORY_NONE}</p>
{:else}
  <Table {columns} rows={slice.rows} rowKey={(row) => row.key} caption={InterventionDetailText.HISTORY_CAPTION}>
    {#snippet cell(row, column)}
      {@const checkIn = row.checkIn}
      {#if column.key === CheckInColumn.DUE}
        {shortDateLabel(row.due)}
      {:else if column.key === CheckInColumn.DATE}
        {checkIn ? shortDateLabel(checkIn.date) : ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.STATUS}
        <Badge label={STATUS[row.status].label} tone={STATUS[row.status].tone} />
      {:else if column.key === CheckInColumn.VALUE}
        {(checkIn && checkInValueLabel(checkIn, intervention)) || ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.REASON}
        {checkIn?.skip_reason ? SKIP_REASON_LABEL[checkIn.skip_reason] : ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.FOCUS}
        {checkIn?.weekly_focus ? WEEKLY_FOCUS_LABEL[checkIn.weekly_focus] : ClassText.EMPTY_VALUE}
      {:else if column.key === CheckInColumn.NOTE}
        {#if checkIn?.note}<LongText text={checkIn.note} />{:else}{ClassText.EMPTY_VALUE}{/if}
      {:else if column.key === CheckInColumn.AUTHOR}
        {checkIn?.author.name ?? ClassText.EMPTY_VALUE}
      {:else if checkIn?.can_edit}
        <IconButton label="{CheckInText.EDIT} {shortDateLabel(checkIn.date)}" icon={Pencil} variant={ButtonVariant.GHOST} size={IconButtonSize.COMPACT} onclick={() => onedit(checkIn)} />
      {/if}
    {/snippet}
    {#snippet footer()}
      <Pagination id="check-in-pages" {slice} pageSize={paging.size} onpage={(page) => paging.go(page)} onpagesize={(size) => paging.setSize(size)} />
    {/snippet}
  </Table>
  {#if plan.more > 0 && slice.page === slice.totalPages}
    <p class="muted">{plan.more} {PlanStatusText.MORE} {shortDateLabel(intervention.review_on)}</p>
  {/if}
{/if}

<style lang="scss">
  .muted {
    margin: var(--space-2) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
