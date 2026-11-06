<script lang="ts">
  import AttendanceRequestsPage from "#lib/components/attendance-requests/AttendanceRequestsPage.svelte";
  import { CorrectionScope } from "#lib/constants/attendance.ts";
  import { AttendanceRequestsState } from "#lib/stores/attendance-requests.svelte.ts";

  const requests = new AttendanceRequestsState(CorrectionScope.MINE);
</script>

<AttendanceRequestsPage {requests} />
