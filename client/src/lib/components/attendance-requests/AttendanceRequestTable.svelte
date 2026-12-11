<script lang="ts">
  import AttendanceStatusText from "#lib/components/attendance/AttendanceStatusText.svelte";
  import { ActionsMenu, Badge, EmptyState, Pagination, Table } from "#lib/components/ui/index.ts";
  import { AttendanceCorrectionStatus, CorrectionView } from "#lib/constants/attendance.ts";
  import { AttendanceCorrectionStatusLabel, AttendanceRequestText } from "#lib/constants/copy.ts";
  import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
  import { AttendanceRequestAction, type AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";
  import type { AttendanceCorrection } from "#lib/validation/attendance.ts";

  let { requests }: { requests: AttendanceRequestsState } = $props();
  const columns: readonly TableColumn[] = [
    { key: "student", label: AttendanceRequestText.STUDENT }, { key: "nis", label: AttendanceRequestText.NIS },
    { key: "class", label: AttendanceRequestText.CLASS }, { key: "date", label: AttendanceRequestText.DATE },
    { key: "from", label: AttendanceRequestText.FROM }, { key: "to", label: AttendanceRequestText.TO },
    { key: "status", label: AttendanceRequestText.STATUS }, { key: "actions", label: AttendanceRequestText.ACTIONS },
  ];
  const labels: Record<AttendanceCorrectionStatus, AttendanceCorrectionStatusLabel> = {
    [AttendanceCorrectionStatus.PENDING]: AttendanceCorrectionStatusLabel.PENDING,
    [AttendanceCorrectionStatus.APPROVED]: AttendanceCorrectionStatusLabel.APPROVED,
    [AttendanceCorrectionStatus.REJECTED]: AttendanceCorrectionStatusLabel.REJECTED,
    [AttendanceCorrectionStatus.CANCELLED]: AttendanceCorrectionStatusLabel.CANCELLED,
  };
  const tones: Record<AttendanceCorrectionStatus, BadgeTone> = {
    [AttendanceCorrectionStatus.PENDING]: BadgeTone.WARNING, [AttendanceCorrectionStatus.APPROVED]: BadgeTone.SUCCESS,
    [AttendanceCorrectionStatus.REJECTED]: BadgeTone.DANGER, [AttendanceCorrectionStatus.CANCELLED]: BadgeTone.NEUTRAL,
  };
  const actions = (item: AttendanceCorrection) => [
    { label: AttendanceRequestText.DETAILS, action: () => requests.openDetails(item) },
    ...(item.can_cancel ? [{ label: AttendanceRequestText.CANCEL, action: () => requests.cancel(item) }] : []),
    ...(item.can_decide ? [
      { label: AttendanceRequestText.APPROVE, action: () => requests.openDecision(item, AttendanceRequestAction.APPROVE) },
      { label: AttendanceRequestText.REJECT, action: () => requests.openDecision(item, AttendanceRequestAction.REJECT) },
    ] : []),
  ];
</script>

{#if requests.slice?.total === 0}
  <EmptyState title={requests.view === CorrectionView.PENDING ? AttendanceRequestText.EMPTY_PENDING : AttendanceRequestText.EMPTY_HISTORY} />
{:else if requests.data && requests.slice}
  <Table {columns} rows={requests.data.items} rowKey={(item) => item.id} caption={AttendanceRequestText.CAPTION}>
    {#snippet cell(item, column)}
      {#if column.key === "student"}{item.student.full_name}
      {:else if column.key === "nis"}{item.student.nis ?? "-"}
      {:else if column.key === "class"}{item.class.name}
      {:else if column.key === "date"}{item.attendance_date}
      {:else if column.key === "from"}<AttendanceStatusText status={item.previous.status} />
      {:else if column.key === "to"}<AttendanceStatusText status={item.proposed.status} />
      {:else if column.key === "status"}<Badge label={labels[item.status]} tone={tones[item.status]} />
      {:else}<ActionsMenu id="attendance-request-{item.id}" label="{AttendanceRequestText.ROW_ACTIONS}: {item.student.full_name}" items={actions(item)} />{/if}
    {/snippet}
    {#snippet footer()}
      <Pagination id="attendance-requests" slice={requests.slice} pageSize={requests.pageSize} onpage={(page) => requests.goTo(page)} onpagesize={(size) => requests.setPageSize(size)} />
    {/snippet}
  </Table>
{/if}
