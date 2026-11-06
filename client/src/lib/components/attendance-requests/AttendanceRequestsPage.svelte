<script lang="ts">
  import { onMount } from "svelte";
  import AttendanceDecisionDialog from "./AttendanceDecisionDialog.svelte";
  import AttendanceRequestDetailsDialog from "./AttendanceRequestDetailsDialog.svelte";
  import AttendanceRequestTable from "./AttendanceRequestTable.svelte";
  import { ErrorState, InlineLoader, SegmentedControl } from "#lib/components/ui/index.ts";
  import { LoadStatus } from "#lib/constants/academic.ts";
  import { CorrectionView } from "#lib/constants/attendance.ts";
  import { AttendanceRequestText } from "#lib/constants/copy.ts";
  import { AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";

  let { requests }: { requests: AttendanceRequestsState } = $props();
  const options = [
    { value: CorrectionView.PENDING, label: AttendanceRequestText.PENDING },
    { value: CorrectionView.HISTORY, label: AttendanceRequestText.HISTORY },
  ];
  onMount(() => requests.load());
</script>

<SegmentedControl id="attendance-request-view" legend={AttendanceRequestText.STATUS} {options} value={requests.view} onchange={(value) => requests.setView(value)} />
{#if requests.status === LoadStatus.OK}
  <AttendanceRequestTable {requests} />
{:else if requests.status === LoadStatus.UNAVAILABLE || requests.status === LoadStatus.NOT_FOUND}
  <ErrorState title={AttendanceRequestText.FAILED_TITLE} onretry={() => requests.load()} />
{:else}
  <InlineLoader label={AttendanceRequestText.LOADING} />
{/if}
<AttendanceRequestDetailsDialog {requests} />
<AttendanceDecisionDialog {requests} />
