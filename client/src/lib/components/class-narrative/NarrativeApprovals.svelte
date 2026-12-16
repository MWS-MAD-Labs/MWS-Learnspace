<script lang="ts">
  import { Badge, Button, Checkbox, EmptyState, ErrorState, InlineLoader, Table } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
  import { NarrativeApprovalText } from "#lib/constants/class-narrative.ts";
  import { LIMITS } from "#lib/constants/limits.ts";
  import { BadgeTone } from "#lib/constants/ui.ts";
  import type { NarrativeApprovalsState } from "#lib/stores/narrative-approvals.svelte.ts";
  import { APPROVAL_COLUMNS, approvalHref, approvalKey, approvalPeriod, approvalPhase } from "#lib/utils/narrative-approvals.ts";
  import { formatSchoolDateTime } from "#lib/utils/school-date.ts";

  // The narratives of every class waiting for this reviewer: chosen and approved together, each opening in the tab of its report to read first.
  let { approvals }: { approvals: NarrativeApprovalsState } = $props();
</script>

{#if approvals.status === LoadStatus.OK && approvals.isReviewer}
  {#if approvals.items.length === 0}
    <EmptyState title={NarrativeApprovalText.NOTHING} />
  {:else}
    <div class="bar">
      <Checkbox id="approvals-all" label={NarrativeApprovalText.SELECT_ALL} checked={approvals.allSelected} indeterminate={approvals.selected.size > 0 && !approvals.allSelected} onchange={() => approvals.toggleAll()} />
      <div class="act">
        <span class="muted">{approvals.selected.size} {NarrativeApprovalText.SELECTED}{approvals.selected.size > LIMITS.NARRATIVE_BATCH_MAX ? ` · ${NarrativeApprovalText.TOO_MANY} ${LIMITS.NARRATIVE_BATCH_MAX}` : ""}</span>
        <Button label={NarrativeApprovalText.APPROVE_SELECTED} title={NarrativeApprovalText.APPROVE_HINT} disabled={!approvals.canApprove} loading={approvals.working} onclick={() => void approvals.approveSelected()} />
      </div>
    </div>
    <Table columns={APPROVAL_COLUMNS} rows={approvals.items} rowKey={approvalKey} caption={NarrativeApprovalText.CAPTION}>
      {#snippet cell(item, column)}
        {@const key = approvalKey(item)}
        {#if column.key === "pick"}
          <Checkbox id="approve-{key}" label="{NarrativeApprovalText.SELECT_ONE} {item.class.name}, {approvalPeriod(item)}" hideLabel checked={approvals.selected.has(key)} onchange={() => approvals.toggle(key)} />
        {:else if column.key === "class"}
          <a class="link" href={approvalHref(item)}>{item.class.name}</a>
        {:else if column.key === "report"}
          {approvalPeriod(item)}
        {:else if column.key === "phase"}
          {approvalPhase(item)}
        {:else if column.key === "since"}
          {formatSchoolDateTime(item.waiting_since, SCHOOL_TIME_ZONE)}
        {:else if approvals.failures[key]}
          <span title={approvals.failures[key]}><Badge label={approvals.failures[key]!} tone={BadgeTone.DANGER} /></span>
        {/if}
      {/snippet}
    </Table>
  {/if}
{:else if approvals.status === LoadStatus.LOADING}
  <InlineLoader label={NarrativeApprovalText.LOADING} />
{:else if approvals.status !== LoadStatus.OK}
  <ErrorState title={NarrativeApprovalText.FAILED} onretry={() => void approvals.load()} />
{/if}

<style lang="scss">
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .act {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .muted {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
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
</style>
